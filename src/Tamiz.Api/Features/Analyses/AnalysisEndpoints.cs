using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using Tamiz.Api.Common.Security;
using Tamiz.Api.Common.Validation;
using Tamiz.Api.Domain.Enums;
using Tamiz.Api.Persistence;
using Tamiz.Api.Services.Scoring;

namespace Tamiz.Api.Features.Analyses;

public static class AnalysisEndpoints
{
    public static IEndpointRouteBuilder MapAnalysisEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/analyses")
            .WithTags("Analyses")
            .RequireAuthorization(AuthorizationPolicies.RequireCandidateOrRecruiter);

        group.MapPost("/deterministic-preview", DeterministicPreviewAsync)
            .AddEndpointFilter<ValidationFilter<DeterministicPreviewRequest>>()
            .Produces<DeterministicPreviewResponse>(StatusCodes.Status200OK)
            .ProducesValidationProblem()
            .ProducesProblem(StatusCodes.Status404NotFound)
            .WithSummary("Calcula en tiempo real la línea base determinista (sin persistir ni consumir tokens de IA).");

        return app;
    }

    private static async Task<IResult> DeterministicPreviewAsync(
        DeterministicPreviewRequest request,
        ClaimsPrincipal principal,
        TamizDbContext db,
        IDeterministicScorer scorer,
        ILoggerFactory loggerFactory,
        CancellationToken ct)
    {
        var userId = principal.GetUserId();
        var role = principal.GetUserRole();

        var cv = await db.CvDocuments
            .AsNoTracking()
            .Where(c => c.Id == request.CvDocumentId && c.OwnerId == userId)
            .Select(c => new { c.Id, c.ExtractedText, c.ContentHash })
            .FirstOrDefaultAsync(ct);

        if (cv is null)
        {
            return Results.Problem(
                statusCode: StatusCodes.Status404NotFound,
                title: "CV no encontrado",
                detail: "No existe un CV accesible con ese identificador.");
        }

        var job = await db.JobPostings
            .AsNoTracking()
            .Where(j => j.Id == request.JobPostingId)
            .Select(j => new
            {
                j.Id,
                j.OwnerId,
                j.Kind,
                j.Status,
                j.PublicSlug,
                j.RawDescription,
                j.MustHaveSkills,
                j.NiceToHaveSkills,
                j.ContentHash
            })
            .FirstOrDefaultAsync(ct);

        var canAccessJob = job is not null && role switch
        {
            UserRole.Candidate => job.OwnerId == userId ||
                                  (job.Kind == JobPostingKind.RecruiterVacancy &&
                                   job.Status == JobPostingStatus.Open &&
                                   job.PublicSlug != null),
            UserRole.Recruiter => job.OwnerId == userId &&
                                  job.Kind == JobPostingKind.RecruiterVacancy,
            _ => false
        };

        if (!canAccessJob || job is null)
        {
            return Results.Problem(
                statusCode: StatusCodes.Status404NotFound,
                title: "Oferta o vacante no encontrada",
                detail: "No existe una oferta o vacante accesible con ese identificador.");
        }

        var result = scorer.Score(
            cv.ExtractedText,
            job.RawDescription,
            job.MustHaveSkills,
            job.NiceToHaveSkills);

        var logger = loggerFactory.CreateLogger("Tamiz.Scoring");
        logger.LogInformation(
            "Preview determinista ejecutado por {UserId} ({Role}): cv={CvId}, job={JobId}, version={Version}, score={Score}, fallbackFinal={FinalScore}, mustHaves={Met}/{Total}",
            userId, role, cv.Id, job.Id, result.ScoringVersion, result.DeterministicScore, result.FallbackFinalScore, result.MustHavesMet, result.MustHavesTotal);

        return Results.Ok(new DeterministicPreviewResponse(
            cv.Id,
            job.Id,
            cv.ContentHash,
            job.ContentHash,
            result));
    }
}