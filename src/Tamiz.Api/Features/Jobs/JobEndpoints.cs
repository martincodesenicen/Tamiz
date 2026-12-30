using System.Security.Claims;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using Tamiz.Api.Common.Pagination;
using Tamiz.Api.Common.Security;
using Tamiz.Api.Common.Validation;
using Tamiz.Api.Domain.Entities;
using Tamiz.Api.Domain.Enums;
using Tamiz.Api.Persistence;

namespace Tamiz.Api.Features.Jobs;

public static class JobEndpoints
{
    public static IEndpointRouteBuilder MapJobEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/jobs").WithTags("Jobs");

        group.MapPost("/vacancies", CreateVacancyAsync)
            .RequireAuthorization(AuthorizationPolicies.RequireRecruiter)
            .AddEndpointFilter<ValidationFilter<CreateVacancyRequest>>()
            .Produces<JobDetailResponse>(StatusCodes.Status201Created)
            .ProducesValidationProblem()
            .ProducesProblem(StatusCodes.Status409Conflict)
            .WithSummary("Crea una vacante gestionada por un recruiter.");

        group.MapPost("/ad-hoc", CreateAdHocAsync)
            .RequireAuthorization(AuthorizationPolicies.RequireCandidate)
            .AddEndpointFilter<ValidationFilter<CreateAdHocJobRequest>>()
            .Produces<JobDetailResponse>(StatusCodes.Status201Created)
            .ProducesValidationProblem()
            .WithSummary("Crea una oferta ad-hoc privada para que un candidato se autoevalúe.");

        group.MapGet("/public", ListPublicAsync)
            .AllowAnonymous()
            .Produces<PagedResponse<PublicJobSummaryResponse>>(StatusCodes.Status200OK)
            .WithSummary("Lista paginada de vacantes abiertas que exponen un PublicSlug.");

        group.MapGet("/public/{slug}", GetPublicBySlugAsync)
            .AllowAnonymous()
            .Produces<PublicJobDetailResponse>(StatusCodes.Status200OK)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .WithSummary("Obtiene una vacante pública abierta por su slug (sin datos privados del recruiter).");

        group.MapGet("", ListMineAsync)
            .RequireAuthorization(AuthorizationPolicies.RequireCandidateOrRecruiter)
            .Produces<PagedResponse<JobSummaryResponse>>(StatusCodes.Status200OK)
            .WithSummary("Lista paginada de vacantes u ofertas propias del usuario autenticado.");

        group.MapGet("/{id:guid}", GetByIdAsync)
            .RequireAuthorization(AuthorizationPolicies.RequireCandidateOrRecruiter)
            .Produces<JobDetailResponse>(StatusCodes.Status200OK)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .WithSummary("Obtiene el detalle completo de una vacante u oferta propia.");

        group.MapPut("/{id:guid}", UpdateAsync)
            .RequireAuthorization(AuthorizationPolicies.RequireCandidateOrRecruiter)
            .AddEndpointFilter<ValidationFilter<UpdateJobRequest>>()
            .Produces<JobDetailResponse>(StatusCodes.Status200OK)
            .ProducesValidationProblem()
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict)
            .WithSummary("Actualiza una vacante u oferta propia y recalcula su ContentHash.");

        group.MapPatch("/{id:guid}/status", UpdateStatusAsync)
            .RequireAuthorization(AuthorizationPolicies.RequireRecruiter)
            .AddEndpointFilter<ValidationFilter<UpdateJobStatusRequest>>()
            .Produces<JobDetailResponse>(StatusCodes.Status200OK)
            .ProducesValidationProblem()
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict)
            .WithSummary("Cambia el estado de una vacante propia (Draft -> Open/Closed, Open <-> Closed).");

        group.MapDelete("/{id:guid}", DeleteAsync)
            .RequireAuthorization(AuthorizationPolicies.RequireCandidateOrRecruiter)
            .Produces(StatusCodes.Status204NoContent)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict)
            .WithSummary("Elimina una oferta ad-hoc o una vacante propia sin postulaciones.");

        return app;
    }

    private static async Task<IResult> CreateVacancyAsync(
        CreateVacancyRequest request,
        ClaimsPrincipal principal,
        TamizDbContext db,
        ILoggerFactory loggerFactory,
        CancellationToken ct)
    {
        var ownerId = principal.GetUserId();
        var description = JobContentHelper.NormalizeDescription(request.RawDescription);
        var mustHaves = JobContentHelper.NormalizeSkillList(request.MustHaveSkills);
        var niceToHaves = JobContentHelper.NormalizeSkillList(request.NiceToHaveSkills);
        var slug = JobContentHelper.NormalizeSlug(request.PublicSlug);
        var now = DateTimeOffset.UtcNow;

        if (slug is not null && await db.JobPostings.AnyAsync(j => j.PublicSlug == slug, ct))
        {
            return SlugConflict();
        }

        var job = new JobPosting
        {
            Id = Guid.NewGuid(),
            OwnerId = ownerId,
            Kind = JobPostingKind.RecruiterVacancy,
            Status = request.OpenImmediately ? JobPostingStatus.Open : JobPostingStatus.Draft,
            Title = request.Title.Trim(),
            CompanyName = TrimOrNull(request.CompanyName),
            PublicSlug = slug,
            RawDescription = description,
            MustHaveSkills = mustHaves,
            NiceToHaveSkills = niceToHaves,
            ContentHash = JobContentHelper.ComputeContentHash(description, mustHaves, niceToHaves),
            CreatedAt = now,
            UpdatedAt = now
        };

        db.JobPostings.Add(job);

        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            return SlugConflict();
        }

        var logger = loggerFactory.CreateLogger("Tamiz.Jobs");
        logger.LogInformation(
            "Vacante creada {JobPostingId} por usuario {OwnerId}: status={Status}, mustHaves={MustCount}, niceToHaves={NiceCount}, public={HasSlug}",
            job.Id, ownerId, job.Status, mustHaves.Count, niceToHaves.Count, slug is not null);

        return Results.Created($"/api/jobs/{job.Id}", ToDetailResponse(job));
    }

    private static async Task<IResult> CreateAdHocAsync(
        CreateAdHocJobRequest request,
        ClaimsPrincipal principal,
        TamizDbContext db,
        ILoggerFactory loggerFactory,
        CancellationToken ct)
    {
        var ownerId = principal.GetUserId();
        var description = JobContentHelper.NormalizeDescription(request.RawDescription);
        var mustHaves = JobContentHelper.NormalizeSkillList(request.MustHaveSkills);
        var niceToHaves = JobContentHelper.NormalizeSkillList(request.NiceToHaveSkills);
        var now = DateTimeOffset.UtcNow;

        var job = new JobPosting
        {
            Id = Guid.NewGuid(),
            OwnerId = ownerId,
            Kind = JobPostingKind.CandidateAdHoc,
            Status = JobPostingStatus.Draft,
            Title = request.Title.Trim(),
            CompanyName = TrimOrNull(request.CompanyName),
            PublicSlug = null,
            RawDescription = description,
            MustHaveSkills = mustHaves,
            NiceToHaveSkills = niceToHaves,
            ContentHash = JobContentHelper.ComputeContentHash(description, mustHaves, niceToHaves),
            CreatedAt = now,
            UpdatedAt = now
        };

        db.JobPostings.Add(job);
        await db.SaveChangesAsync(ct);

        var logger = loggerFactory.CreateLogger("Tamiz.Jobs");
        logger.LogInformation(
            "Oferta ad-hoc creada {JobPostingId} por usuario {OwnerId}: mustHaves={MustCount}, niceToHaves={NiceCount}",
            job.Id, ownerId, mustHaves.Count, niceToHaves.Count);

        return Results.Created($"/api/jobs/{job.Id}", ToDetailResponse(job));
    }

    private static async Task<IResult> ListMineAsync(
        ClaimsPrincipal principal,
        TamizDbContext db,
        [FromQuery] JobPostingKind? kind = null,
        [FromQuery] JobPostingStatus? status = null,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        CancellationToken ct = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 50);

        var ownerId = principal.GetUserId();
        var query = db.JobPostings
            .AsNoTracking()
            .Where(j => j.OwnerId == ownerId);

        if (kind.HasValue)
        {
            query = query.Where(j => j.Kind == kind.Value);
        }

        if (status.HasValue)
        {
            query = query.Where(j => j.Status == status.Value);
        }

        var totalItems = await query.CountAsync(ct);

        var items = await query
            .OrderByDescending(j => j.CreatedAt)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(j => new JobSummaryResponse(
                j.Id,
                j.Kind,
                j.Status,
                j.Title,
                j.CompanyName,
                j.PublicSlug,
                j.MustHaveSkills.Count,
                j.NiceToHaveSkills.Count,
                j.ContentHash,
                j.CreatedAt,
                j.UpdatedAt))
            .ToListAsync(ct);

        return Results.Ok(PagedResponse<JobSummaryResponse>.Create(items, page, pageSize, totalItems));
    }

    private static async Task<IResult> GetByIdAsync(
        Guid id,
        ClaimsPrincipal principal,
        TamizDbContext db,
        CancellationToken ct)
    {
        var ownerId = principal.GetUserId();

        var job = await db.JobPostings
            .AsNoTracking()
            .FirstOrDefaultAsync(j => j.Id == id && j.OwnerId == ownerId, ct);

        return job is null
            ? JobNotFound()
            : Results.Ok(ToDetailResponse(job));
    }

    private static async Task<IResult> ListPublicAsync(
        TamizDbContext db,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        CancellationToken ct = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 50);

        var query = db.JobPostings
            .AsNoTracking()
            .Where(j => j.Kind == JobPostingKind.RecruiterVacancy &&
                        j.Status == JobPostingStatus.Open &&
                        j.PublicSlug != null);

        var totalItems = await query.CountAsync(ct);

        var items = await query
            .OrderByDescending(j => j.UpdatedAt)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(j => new PublicJobSummaryResponse(
                j.Id,
                j.PublicSlug!,
                j.Title,
                j.CompanyName,
                j.MustHaveSkills.Count,
                j.NiceToHaveSkills.Count,
                j.UpdatedAt))
            .ToListAsync(ct);

        return Results.Ok(PagedResponse<PublicJobSummaryResponse>.Create(items, page, pageSize, totalItems));
    }

    private static async Task<IResult> GetPublicBySlugAsync(
        string slug,
        TamizDbContext db,
        CancellationToken ct)
    {
        var normalizedSlug = JobContentHelper.NormalizeSlug(slug);
        if (!JobContentHelper.IsValidSlug(normalizedSlug))
        {
            return JobNotFound();
        }

        var job = await db.JobPostings
            .AsNoTracking()
            .Where(j => j.Kind == JobPostingKind.RecruiterVacancy &&
                        j.Status == JobPostingStatus.Open &&
                        j.PublicSlug == normalizedSlug)
            .Select(j => new PublicJobDetailResponse(
                j.Id,
                j.PublicSlug!,
                j.Title,
                j.CompanyName,
                j.RawDescription,
                j.MustHaveSkills,
                j.NiceToHaveSkills,
                j.CreatedAt,
                j.UpdatedAt))
            .FirstOrDefaultAsync(ct);

        return job is null ? JobNotFound() : Results.Ok(job);
    }

    private static async Task<IResult> UpdateAsync(
        Guid id,
        UpdateJobRequest request,
        ClaimsPrincipal principal,
        TamizDbContext db,
        ILoggerFactory loggerFactory,
        CancellationToken ct)
    {
        var ownerId = principal.GetUserId();

        var job = await db.JobPostings
            .FirstOrDefaultAsync(j => j.Id == id && j.OwnerId == ownerId, ct);

        if (job is null)
        {
            return JobNotFound();
        }

        var normalizedSlug = JobContentHelper.NormalizeSlug(request.PublicSlug);
        if (job.Kind == JobPostingKind.CandidateAdHoc && normalizedSlug is not null)
        {
            return Results.ValidationProblem(new Dictionary<string, string[]>
            {
                ["PublicSlug"] = ["Las ofertas ad-hoc de candidatos son privadas y no admiten PublicSlug."]
            });
        }

        var mustHaves = JobContentHelper.NormalizeSkillList(request.MustHaveSkills);
        var niceToHaves = JobContentHelper.NormalizeSkillList(request.NiceToHaveSkills);

        if (job.Kind == JobPostingKind.RecruiterVacancy &&
            job.Status == JobPostingStatus.Open &&
            mustHaves.Count == 0)
        {
            return Results.ValidationProblem(new Dictionary<string, string[]>
            {
                ["MustHaveSkills"] = ["Una vacante abierta debe mantener al menos un requisito obligatorio."]
            });
        }

        if (normalizedSlug is not null &&
            !string.Equals(job.PublicSlug, normalizedSlug, StringComparison.Ordinal) &&
            await db.JobPostings.AnyAsync(j => j.PublicSlug == normalizedSlug && j.Id != job.Id, ct))
        {
            return SlugConflict();
        }

        var description = JobContentHelper.NormalizeDescription(request.RawDescription);

        job.Title = request.Title.Trim();
        job.CompanyName = TrimOrNull(request.CompanyName);
        job.RawDescription = description;
        job.MustHaveSkills = mustHaves;
        job.NiceToHaveSkills = niceToHaves;
        job.PublicSlug = job.Kind == JobPostingKind.RecruiterVacancy ? normalizedSlug : null;
        job.ContentHash = JobContentHelper.ComputeContentHash(description, mustHaves, niceToHaves);
        job.UpdatedAt = DateTimeOffset.UtcNow;

        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            return SlugConflict();
        }

        var logger = loggerFactory.CreateLogger("Tamiz.Jobs");
        logger.LogInformation(
            "JobPosting actualizado {JobPostingId} por usuario {OwnerId}: mustHaves={MustCount}, niceToHaves={NiceCount}",
            job.Id, ownerId, mustHaves.Count, niceToHaves.Count);

        return Results.Ok(ToDetailResponse(job));
    }

    private static async Task<IResult> UpdateStatusAsync(
        Guid id,
        UpdateJobStatusRequest request,
        ClaimsPrincipal principal,
        TamizDbContext db,
        ILoggerFactory loggerFactory,
        CancellationToken ct)
    {
        var ownerId = principal.GetUserId();

        var job = await db.JobPostings
            .FirstOrDefaultAsync(j => j.Id == id && j.OwnerId == ownerId && j.Kind == JobPostingKind.RecruiterVacancy, ct);

        if (job is null)
        {
            return JobNotFound();
        }

        if (!JobContentHelper.TryParseStatus(request.Status, out var targetStatus))
        {
            return Results.ValidationProblem(new Dictionary<string, string[]>
            {
                ["Status"] = ["El estado debe ser 'Draft', 'Open' o 'Closed'."]
            });
        }

        if (!JobContentHelper.CanTransitionStatus(job.Status, targetStatus))
        {
            return Results.Problem(
                statusCode: StatusCodes.Status409Conflict,
                title: "Transición de estado inválida",
                detail: $"No se puede pasar una vacante de '{job.Status}' a '{targetStatus}'.");
        }

        if (targetStatus == JobPostingStatus.Open && job.MustHaveSkills.Count == 0)
        {
            return Results.ValidationProblem(new Dictionary<string, string[]>
            {
                ["MustHaveSkills"] = ["Agregá al menos un requisito obligatorio antes de abrir la vacante."]
            });
        }

        var previous = job.Status;
        job.Status = targetStatus;
        job.UpdatedAt = DateTimeOffset.UtcNow;

        await db.SaveChangesAsync(ct);

        var logger = loggerFactory.CreateLogger("Tamiz.Jobs");
        logger.LogInformation(
            "Estado de vacante {JobPostingId} actualizado por {OwnerId}: {Previous} -> {Target}",
            job.Id, ownerId, previous, targetStatus);

        return Results.Ok(ToDetailResponse(job));
    }

    private static async Task<IResult> DeleteAsync(
        Guid id,
        ClaimsPrincipal principal,
        TamizDbContext db,
        ILoggerFactory loggerFactory,
        CancellationToken ct)
    {
        var ownerId = principal.GetUserId();

        var job = await db.JobPostings
            .FirstOrDefaultAsync(j => j.Id == id && j.OwnerId == ownerId, ct);

        if (job is null)
        {
            return JobNotFound();
        }

        if (job.Kind == JobPostingKind.RecruiterVacancy)
        {
            var hasApplications = await db.JobApplications
                .AsNoTracking()
                .AnyAsync(a => a.JobPostingId == job.Id, ct);

            if (hasApplications)
            {
                return Results.Problem(
                    statusCode: StatusCodes.Status409Conflict,
                    title: "Vacante con postulaciones",
                    detail: "No se puede eliminar una vacante que ya tiene postulaciones registradas. Cerrala cambiando su estado a 'Closed'.");
            }
        }

        db.JobPostings.Remove(job);
        await db.SaveChangesAsync(ct);

        var logger = loggerFactory.CreateLogger("Tamiz.Jobs");
        logger.LogInformation("JobPosting eliminado {JobPostingId} por usuario {OwnerId}", job.Id, ownerId);

        return Results.NoContent();
    }

    private static string? TrimOrNull(string? value) =>
        string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private static IResult JobNotFound() =>
        Results.Problem(
            statusCode: StatusCodes.Status404NotFound,
            title: "Oferta o vacante no encontrada",
            detail: "No existe una oferta o vacante accesible con ese identificador.");

    private static IResult SlugConflict() =>
        Results.Problem(
            statusCode: StatusCodes.Status409Conflict,
            title: "Slug ya utilizado",
            detail: "Ese PublicSlug ya pertenece a otra vacante. Elegí un identificador distinto.");

    private static JobDetailResponse ToDetailResponse(JobPosting job) =>
        new(
            job.Id,
            job.Kind,
            job.Status,
            job.Title,
            job.CompanyName,
            job.PublicSlug,
            job.RawDescription,
            job.MustHaveSkills,
            job.NiceToHaveSkills,
            job.ContentHash,
            job.CreatedAt,
            job.UpdatedAt);
}