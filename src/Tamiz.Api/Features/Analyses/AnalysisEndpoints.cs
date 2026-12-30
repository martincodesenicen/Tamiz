using System.Security.Claims;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Tamiz.Api.Common.Pagination;
using Tamiz.Api.Common.Security;
using Tamiz.Api.Common.Validation;
using Tamiz.Api.Domain.Enums;
using Tamiz.Api.Persistence;
using Tamiz.Api.Services.Ai;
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

        group.MapPost("", CreateAnalysisAsync)
            .AddEndpointFilter<ValidationFilter<CreateAnalysisRequest>>()
            .Produces<AnalysisDetailResponse>(StatusCodes.Status200OK)
            .Produces<AnalysisDetailResponse>(StatusCodes.Status201Created)
            .ProducesValidationProblem()
            .ProducesProblem(StatusCodes.Status404NotFound)
            .WithSummary("Ejecuta un análisis híbrido (determinista + IA) con caché SHA-256 y fallback ante fallos.");

        group.MapGet("/compare", CompareByJobAsync)
            .Produces<AnalysisComparisonResponse>(StatusCodes.Status200OK)
            .ProducesValidationProblem()
            .ProducesProblem(StatusCodes.Status404NotFound)
            .WithSummary("Compara la evolución cronológica de los análisis propios contra una misma oferta.");

        group.MapGet("", ListMineAsync)
            .Produces<PagedResponse<AnalysisSummaryResponse>>(StatusCodes.Status200OK)
            .WithSummary("Lista paginada del historial de análisis del usuario autenticado.");

        group.MapGet("/{id:guid}", GetByIdAsync)
            .Produces<AnalysisDetailResponse>(StatusCodes.Status200OK)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .WithSummary("Obtiene el detalle completo de un análisis propio.");

        group.MapPost("/{id:guid}/retry-semantic", RetrySemanticAsync)
            .Produces<AnalysisDetailResponse>(StatusCodes.Status200OK)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict)
            .WithSummary("Reintenta la evaluación semántica sobre un análisis en PendingSemantic o SemanticFailed.");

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

        var (inputs, error) = await TryLoadAccessibleInputsAsync(
            request.CvDocumentId, request.JobPostingId, userId, role, db, ct);
        if (error is not null || inputs is null)
        {
            return error!;
        }

        var result = scorer.Score(
            inputs.CvExtractedText,
            inputs.JobRawDescription,
            inputs.MustHaveSkills,
            inputs.NiceToHaveSkills);

        var logger = loggerFactory.CreateLogger("Tamiz.Scoring");
        logger.LogInformation(
            "Preview determinista ejecutado por {UserId} ({Role}): cv={CvId}, job={JobId}, version={Version}, score={Score}, fallbackFinal={FinalScore}, mustHaves={Met}/{Total}",
            userId, role, inputs.CvId, inputs.JobId, result.ScoringVersion, result.DeterministicScore, result.FallbackFinalScore, result.MustHavesMet, result.MustHavesTotal);

        return Results.Ok(new DeterministicPreviewResponse(
            inputs.CvId,
            inputs.JobId,
            inputs.CvContentHash,
            inputs.JobContentHash,
            result));
    }

    private static async Task<IResult> CreateAnalysisAsync(
        CreateAnalysisRequest request,
        ClaimsPrincipal principal,
        TamizDbContext db,
        IDeterministicScorer scorer,
        ISemanticEvaluator semanticEvaluator,
        ILoggerFactory loggerFactory,
        CancellationToken ct)
    {
        var userId = principal.GetUserId();
        var role = principal.GetUserRole();
        var audience = role == UserRole.Recruiter ? AnalysisAudience.Recruiter : AnalysisAudience.Candidate;

        var (inputs, error) = await TryLoadAccessibleInputsAsync(
            request.CvDocumentId, request.JobPostingId, userId, role, db, ct);
        if (error is not null || inputs is null)
        {
            return error!;
        }

        var exec = await AnalysisRunner.ExecuteOrGetCachedAsync(
            initiatedByUserId: userId,
            audience: audience,
            inputs: inputs,
            forceReanalyze: request.ForceReanalyze,
            executeAi: true,
            skipAiReason: SemanticFailureCodes.Disabled,
            db: db,
            scorer: scorer,
            semanticEvaluator: semanticEvaluator,
            ct: ct);

        var logger = loggerFactory.CreateLogger("Tamiz.Analyses");
        var run = exec.Run;

        if (exec.CacheHit)
        {
            logger.LogInformation(
                "Cache hit en análisis {AnalysisRunId} para usuario {UserId} (audience={Audience})",
                run.Id, userId, audience);

            return Results.Ok(AnalysisRunner.ToDetailResponse(run, inputs.CvLabel, inputs.JobTitle, cacheHit: true, scorer));
        }

        logger.LogInformation(
            "Análisis creado {AnalysisRunId} por {UserId} ({Audience}): status={Status}, det={Det}, ai={Ai}, final={Final}, tokens={InTok}/{OutTok}, ms={DurationMs}",
            run.Id, userId, audience, run.Status, run.DeterministicScore, run.AiScore, run.FinalScore, run.InputTokens, run.OutputTokens, run.DurationMs);

        return Results.Created(
            $"/api/analyses/{run.Id}",
            AnalysisRunner.ToDetailResponse(run, inputs.CvLabel, inputs.JobTitle, cacheHit: false, scorer));
    }

    private static async Task<IResult> CompareByJobAsync(
        ClaimsPrincipal principal,
        TamizDbContext db,
        [FromQuery] Guid jobPostingId,
        CancellationToken ct = default)
    {
        if (jobPostingId == Guid.Empty)
        {
            return Results.ValidationProblem(new Dictionary<string, string[]>
            {
                ["jobPostingId"] = ["El parámetro jobPostingId es obligatorio."]
            });
        }

        var userId = principal.GetUserId();

        var records = await db.AnalysisRuns
            .AsNoTracking()
            .Where(a => a.InitiatedByUserId == userId && a.JobPostingId == jobPostingId)
            .OrderByDescending(a => a.CreatedAt)
            .Take(50)
            .Select(a => new
            {
                Run = a,
                CvLabel = a.CvDocument.Label,
                JobTitle = a.JobPosting.Title
            })
            .ToListAsync(ct);

        if (records.Count == 0)
        {
            return Results.Problem(
                statusCode: StatusCodes.Status404NotFound,
                title: "Sin análisis comparables",
                detail: "No existen análisis propios asociados a esa oferta.");
        }

        records.Reverse();
        var runs = records.Select(r => r.Run).ToList();
        var cvLabels = records
            .GroupBy(r => r.Run.CvDocumentId)
            .ToDictionary(g => g.Key, g => g.First().CvLabel);

        return Results.Ok(AnalysisComparisonBuilder.Build(jobPostingId, records[0].JobTitle, runs, cvLabels));
    }

    private static async Task<IResult> ListMineAsync(
        ClaimsPrincipal principal,
        TamizDbContext db,
        [FromQuery] Guid? jobPostingId = null,
        [FromQuery] Guid? cvDocumentId = null,
        [FromQuery] AnalysisStatus? status = null,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        CancellationToken ct = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 50);

        var userId = principal.GetUserId();
        var query = db.AnalysisRuns
            .AsNoTracking()
            .Where(a => a.InitiatedByUserId == userId);

        if (jobPostingId.HasValue)
        {
            query = query.Where(a => a.JobPostingId == jobPostingId.Value);
        }

        if (cvDocumentId.HasValue)
        {
            query = query.Where(a => a.CvDocumentId == cvDocumentId.Value);
        }

        if (status.HasValue)
        {
            query = query.Where(a => a.Status == status.Value);
        }

        var totalItems = await query.CountAsync(ct);

        var items = await query
            .OrderByDescending(a => a.CreatedAt)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(a => new AnalysisSummaryResponse(
                a.Id,
                a.Audience,
                a.Status,
                a.FailureReason,
                a.CvDocumentId,
                a.CvDocument.Label,
                a.JobPostingId,
                a.JobPosting.Title,
                a.DeterministicScore,
                a.AiScore,
                a.FinalScore,
                a.MustHavesMet,
                a.MustHavesTotal,
                a.AllMustHavesMet,
                a.ScoringVersion,
                a.PromptVersion,
                a.ModelName,
                a.CreatedAt))
            .ToListAsync(ct);

        return Results.Ok(PagedResponse<AnalysisSummaryResponse>.Create(items, page, pageSize, totalItems));
    }

    private static async Task<IResult> GetByIdAsync(
        Guid id,
        ClaimsPrincipal principal,
        TamizDbContext db,
        IDeterministicScorer scorer,
        CancellationToken ct)
    {
        var userId = principal.GetUserId();

        var record = await db.AnalysisRuns
            .AsNoTracking()
            .Where(a => a.Id == id && a.InitiatedByUserId == userId)
            .Select(a => new
            {
                Run = a,
                CvLabel = a.CvDocument.Label,
                JobTitle = a.JobPosting.Title
            })
            .FirstOrDefaultAsync(ct);

        return record is null
            ? AnalysisNotFound()
            : Results.Ok(AnalysisRunner.ToDetailResponse(record.Run, record.CvLabel, record.JobTitle, cacheHit: false, scorer));
    }

    private static async Task<IResult> RetrySemanticAsync(
        Guid id,
        ClaimsPrincipal principal,
        TamizDbContext db,
        IDeterministicScorer scorer,
        ISemanticEvaluator semanticEvaluator,
        ILoggerFactory loggerFactory,
        CancellationToken ct)
    {
        var userId = principal.GetUserId();

        var run = await db.AnalysisRuns
            .Include(a => a.CvDocument)
            .Include(a => a.JobPosting)
            .FirstOrDefaultAsync(a => a.Id == id && a.InitiatedByUserId == userId, ct);

        if (run is null)
        {
            return AnalysisNotFound();
        }

        if (run.Status == AnalysisStatus.Completed)
        {
            return Results.Problem(
                statusCode: StatusCodes.Status409Conflict,
                title: "Análisis ya completado",
                detail: "Este análisis ya cuenta con evaluación semántica completada. Usá POST /api/analyses con forceReanalyze=true si querés crear una nueva corrida.");
        }

        var detResult = AnalysisRunner.DeserializeDeterministic(run.DeterministicDetail);

        var semanticOutcome = await semanticEvaluator.EvaluateAsync(
            new SemanticEvaluationRequest(
                Audience: run.Audience,
                CvExtractedText: run.CvDocument.ExtractedText,
                CvFormatWarnings: AnalysisRunner.DeserializeWarnings(run.CvDocument.FormatWarnings),
                JobTitle: run.JobPosting.Title,
                JobRawDescription: run.JobPosting.RawDescription,
                MustHaveSkills: run.JobPosting.MustHaveSkills,
                NiceToHaveSkills: run.JobPosting.NiceToHaveSkills,
                DeterministicResult: detResult),
            ct);

        var combined = scorer.CombineWithAi(
            run.DeterministicScore,
            semanticOutcome.AiScore,
            run.MustHavesTotal,
            run.MustHavesMet);

        run.Status = semanticOutcome.TargetStatus;
        run.FailureReason = semanticOutcome.FailureReason;
        run.AiScore = semanticOutcome.AiScore;
        run.RawCombinedScore = combined.RawCombinedScore;
        run.FinalScore = combined.FinalScore;
        run.PromptVersion = semanticOutcome.PromptVersion;
        run.CacheKey = AnalysisCacheKey.Compute(
            run.CvDocument.ContentHash,
            run.JobPosting.ContentHash,
            run.ScoringVersion,
            semanticOutcome.PromptVersion,
            run.Audience);
        run.ModelName = semanticOutcome.ModelName;
        run.InputTokens = semanticOutcome.InputTokens;
        run.OutputTokens = semanticOutcome.OutputTokens;
        run.DurationMs = semanticOutcome.DurationMs;
        run.SemanticDetail = semanticOutcome.Detail is null
            ? null
            : JsonSerializer.Serialize(semanticOutcome.Detail, AnalysisRunner.JsonOptions);

        await db.SaveChangesAsync(ct);

        var logger = loggerFactory.CreateLogger("Tamiz.Analyses");
        logger.LogInformation(
            "Reintento semántico en {AnalysisRunId} por {UserId}: status={Status}, ai={Ai}, final={Final}, ms={DurationMs}",
            run.Id, userId, run.Status, run.AiScore, run.FinalScore, run.DurationMs);

        return Results.Ok(AnalysisRunner.ToDetailResponse(run, run.CvDocument.Label, run.JobPosting.Title, cacheHit: false, scorer));
    }

    private static async Task<(AnalysisExecutionInputs? Inputs, IResult? Error)> TryLoadAccessibleInputsAsync(
        Guid cvDocumentId,
        Guid jobPostingId,
        Guid userId,
        UserRole role,
        TamizDbContext db,
        CancellationToken ct)
    {
        var cv = await db.CvDocuments
            .AsNoTracking()
            .Where(c => c.Id == cvDocumentId && c.OwnerId == userId)
            .Select(c => new
            {
                c.Id,
                c.Label,
                c.ContentHash,
                c.ExtractedText,
                c.FormatWarnings
            })
            .FirstOrDefaultAsync(ct);

        if (cv is null)
        {
            return (null, Results.Problem(
                statusCode: StatusCodes.Status404NotFound,
                title: "CV no encontrado",
                detail: "No existe un CV accesible con ese identificador."));
        }

        var job = await db.JobPostings
            .AsNoTracking()
            .Where(j => j.Id == jobPostingId)
            .Select(j => new
            {
                j.Id,
                j.OwnerId,
                j.Kind,
                j.Status,
                j.PublicSlug,
                j.Title,
                j.ContentHash,
                j.RawDescription,
                j.MustHaveSkills,
                j.NiceToHaveSkills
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
            return (null, Results.Problem(
                statusCode: StatusCodes.Status404NotFound,
                title: "Oferta o vacante no encontrada",
                detail: "No existe una oferta o vacante accesible con ese identificador."));
        }

        return (new AnalysisExecutionInputs(
            cv.Id,
            cv.Label,
            cv.ContentHash,
            cv.ExtractedText,
            cv.FormatWarnings,
            job.Id,
            job.Title,
            job.ContentHash,
            job.RawDescription,
            job.MustHaveSkills,
            job.NiceToHaveSkills), null);
    }

    private static IResult AnalysisNotFound() =>
        Results.Problem(
            statusCode: StatusCodes.Status404NotFound,
            title: "Análisis no encontrado",
            detail: "No existe un análisis accesible con ese identificador.");
}