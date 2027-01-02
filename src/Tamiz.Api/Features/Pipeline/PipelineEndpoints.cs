using System.Diagnostics;
using System.Security.Claims;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using Tamiz.Api.Common.Pagination;
using Tamiz.Api.Common.Security;
using Tamiz.Api.Common.Validation;
using Tamiz.Api.Domain.Entities;
using Tamiz.Api.Domain.Enums;
using Tamiz.Api.Features.Analyses;
using Tamiz.Api.Features.Jobs;
using Tamiz.Api.Persistence;
using Tamiz.Api.Services.Ai;
using Tamiz.Api.Services.Scoring;

namespace Tamiz.Api.Features.Pipeline;

public static class PipelineEndpoints
{
    public static IEndpointRouteBuilder MapPipelineEndpoints(this IEndpointRouteBuilder app)
    {
        var jobsGroup = app.MapGroup("/api/jobs").WithTags("Pipeline");

        jobsGroup.MapPost("/{jobId:guid}/applications", CreateApplicationAsync)
            .RequireAuthorization(AuthorizationPolicies.RequireRecruiter)
            .AddEndpointFilter<ValidationFilter<CreateApplicationRequest>>()
            .Produces<PipelineApplicationDetailResponse>(StatusCodes.Status201Created)
            .ProducesValidationProblem()
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict)
            .WithSummary("Agrega un CV propio del recruiter a una vacante y ejecuta su análisis.");

        jobsGroup.MapPost("/{jobId:guid}/applications/batch", BatchCreateApplicationsAsync)
            .RequireAuthorization(AuthorizationPolicies.RequireRecruiter)
            .AddEndpointFilter<ValidationFilter<BatchCreateApplicationsRequest>>()
            .Produces<BatchCreateApplicationsResponse>(StatusCodes.Status200OK)
            .ProducesValidationProblem()
            .ProducesProblem(StatusCodes.Status404NotFound)
            .WithSummary("Agrega hasta 5 CVs propios a una vacante en forma secuencial con presupuesto de tiempo para IA.");

        jobsGroup.MapGet("/{jobId:guid}/applications", ListRankingAsync)
            .RequireAuthorization(AuthorizationPolicies.RequireRecruiter)
            .Produces<PagedResponse<PipelineApplicationSummaryResponse>>(StatusCodes.Status200OK)
            .ProducesValidationProblem()
            .ProducesProblem(StatusCodes.Status404NotFound)
            .WithSummary("Lista paginada y rankeada de postulantes de una vacante con filtros.");

        jobsGroup.MapPost("/public/{slug}/apply", ApplyToPublicJobAsync)
            .RequireAuthorization(AuthorizationPolicies.RequireCandidate)
            .AddEndpointFilter<ValidationFilter<ApplyToPublicJobRequest>>()
            .Produces<CandidateApplicationResponse>(StatusCodes.Status201Created)
            .ProducesValidationProblem()
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict)
            .WithSummary("Permite a un candidato postularse a una vacante pública abierta (calcula base determinista sin gastar IA).");

        var appsGroup = app.MapGroup("/api/applications").WithTags("Pipeline");

        appsGroup.MapGet("/mine", ListMyApplicationsAsync)
            .RequireAuthorization(AuthorizationPolicies.RequireCandidate)
            .Produces<PagedResponse<CandidateApplicationResponse>>(StatusCodes.Status200OK)
            .WithSummary("Lista paginada de postulaciones enviadas por el candidato (sin notas ni resumen del recruiter).");

        appsGroup.MapGet("/{applicationId:guid}", GetApplicationDetailAsync)
            .RequireAuthorization(AuthorizationPolicies.RequireRecruiter)
            .Produces<PipelineApplicationDetailResponse>(StatusCodes.Status200OK)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .WithSummary("Obtiene detalle de una postulación propia, análisis completo y notas privadas.");

        appsGroup.MapPost("/{applicationId:guid}/analyze", AnalyzeApplicationAsync)
            .RequireAuthorization(AuthorizationPolicies.RequireRecruiter)
            .Produces<AnalysisDetailResponse>(StatusCodes.Status200OK)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .WithSummary("Ejecuta o recalcula el análisis híbrido (audiencia Recruiter) para una postulación.");

        appsGroup.MapPatch("/{applicationId:guid}/status", UpdateStatusAsync)
            .RequireAuthorization(AuthorizationPolicies.RequireRecruiter)
            .AddEndpointFilter<ValidationFilter<UpdateApplicationStatusRequest>>()
            .Produces<PipelineApplicationSummaryResponse>(StatusCodes.Status200OK)
            .ProducesValidationProblem()
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict)
            .WithSummary("Actualiza el estado de una postulación respetando las transiciones del pipeline.");

        appsGroup.MapDelete("/{applicationId:guid}", DeleteApplicationAsync)
            .RequireAuthorization(AuthorizationPolicies.RequireRecruiter)
            .Produces(StatusCodes.Status204NoContent)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .WithSummary("Elimina una postulación propia junto con sus notas privadas.");

        appsGroup.MapGet("/{applicationId:guid}/notes", ListNotesAsync)
            .RequireAuthorization(AuthorizationPolicies.RequireRecruiter)
            .Produces<PagedResponse<ApplicationNoteResponse>>(StatusCodes.Status200OK)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .WithSummary("Lista paginada de notas privadas de una postulación.");

        appsGroup.MapPost("/{applicationId:guid}/notes", CreateNoteAsync)
            .RequireAuthorization(AuthorizationPolicies.RequireRecruiter)
            .AddEndpointFilter<ValidationFilter<CreateApplicationNoteRequest>>()
            .Produces<ApplicationNoteResponse>(StatusCodes.Status201Created)
            .ProducesValidationProblem()
            .ProducesProblem(StatusCodes.Status404NotFound)
            .WithSummary("Agrega una nota privada a una postulación propia.");

		appsGroup.MapPatch("/mine/{applicationId:guid}/cv", UpdateMyApplicationCvAsync)
			.RequireAuthorization(AuthorizationPolicies.RequireCandidate)
			.AddEndpointFilter<ValidationFilter<ApplyToPublicJobRequest>>()
			.Produces<CandidateApplicationResponse>(StatusCodes.Status200OK)
			.ProducesValidationProblem()
			.ProducesProblem(StatusCodes.Status404NotFound)
			.ProducesProblem(StatusCodes.Status409Conflict)
			.WithSummary("Permite al candidato cambiar el CV de una postulación propia en una vacante abierta.");

        appsGroup.MapDelete("/{applicationId:guid}/notes/{noteId:guid}", DeleteNoteAsync)
            .RequireAuthorization(AuthorizationPolicies.RequireRecruiter)
            .Produces(StatusCodes.Status204NoContent)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .WithSummary("Elimina una nota privada de una postulación propia.");

        return app;
    }

    private static async Task<IResult> CreateApplicationAsync(
        Guid jobId,
        CreateApplicationRequest request,
        ClaimsPrincipal principal,
        TamizDbContext db,
        IDeterministicScorer scorer,
        ISemanticEvaluator semanticEvaluator,
        ILoggerFactory loggerFactory,
        CancellationToken ct)
    {
        var recruiterId = principal.GetUserId();

        var job = await db.JobPostings
            .AsNoTracking()
            .FirstOrDefaultAsync(j =>
                j.Id == jobId &&
                j.OwnerId == recruiterId &&
                j.Kind == JobPostingKind.RecruiterVacancy, ct);

        if (job is null)
        {
            return VacancyNotFound();
        }

        var cv = await db.CvDocuments
            .AsNoTracking()
            .FirstOrDefaultAsync(c => c.Id == request.CvDocumentId && c.OwnerId == recruiterId, ct);

        if (cv is null)
        {
            return CvNotFound();
        }

        var exists = await db.JobApplications
            .AsNoTracking()
            .AnyAsync(a => a.JobPostingId == job.Id && a.CvDocumentId == cv.Id, ct);

        if (exists)
        {
            return DuplicateApplication();
        }

        var exec = await AnalysisRunner.ExecuteOrGetCachedAsync(
            initiatedByUserId: recruiterId,
            audience: AnalysisAudience.Recruiter,
            inputs: BuildInputs(cv, job),
            forceReanalyze: false,
            executeAi: request.AnalyzeWithAi,
            skipAiReason: SemanticFailureCodes.Disabled,
            db: db,
            scorer: scorer,
            semanticEvaluator: semanticEvaluator,
            ct: ct);

        var now = DateTimeOffset.UtcNow;
        var application = new JobApplication
        {
            Id = Guid.NewGuid(),
            JobPostingId = job.Id,
            CvDocumentId = cv.Id,
            CandidateUserId = null,
            LatestAnalysisRunId = exec.Run.Id,
            Status = ApplicationStatus.New,
            CreatedAt = now,
            UpdatedAt = now
        };

        db.JobApplications.Add(application);

        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            return DuplicateApplication();
        }

        var logger = loggerFactory.CreateLogger("Tamiz.Pipeline");
        logger.LogInformation(
            "Postulación creada {ApplicationId} en vacante {JobPostingId} por {RecruiterId}: cv={CvId}, analysisStatus={AnalysisStatus}, finalScore={Score}",
            application.Id, job.Id, recruiterId, cv.Id, exec.Run.Status, exec.Run.FinalScore);

        var detail = new PipelineApplicationDetailResponse(
            ApplicationId: application.Id,
            JobPostingId: job.Id,
            JobTitle: job.Title,
            CvDocumentId: cv.Id,
            CvLabel: cv.Label,
            IsExternalUpload: true,
            CvSourceFormat: cv.SourceFormat,
            CvPageCount: cv.PageCount,
            CvExtractedText: cv.ExtractedText,
            CvFormatWarnings: AnalysisRunner.DeserializeWarnings(cv.FormatWarnings),
            Status: application.Status,
            LatestAnalysis: AnalysisRunner.ToDetailResponse(exec.Run, cv.Label, job.Title, exec.CacheHit, scorer),
            Notes: [],
            CreatedAt: application.CreatedAt,
            UpdatedAt: application.UpdatedAt);

        return Results.Created($"/api/applications/{application.Id}", detail);
    }
	
	private static async Task<IResult> UpdateMyApplicationCvAsync(
		Guid applicationId,
		ApplyToPublicJobRequest request,
		ClaimsPrincipal principal,
		TamizDbContext db,
		IDeterministicScorer scorer,
		ISemanticEvaluator semanticEvaluator,
		ILoggerFactory loggerFactory,
		CancellationToken ct)
	{
		var candidateId = principal.GetUserId();

		var application = await db.JobApplications
			.Include(a => a.JobPosting)
			.FirstOrDefaultAsync(a =>
				a.Id == applicationId &&
				a.CandidateUserId == candidateId, ct);

		if (application is null)
		{
			return ApplicationNotFound();
		}

		if (application.JobPosting.Kind != JobPostingKind.RecruiterVacancy ||
			application.JobPosting.Status != JobPostingStatus.Open)
		{
			return Results.Problem(
				statusCode: StatusCodes.Status409Conflict,
				title: "Vacante cerrada",
				detail: "No es posible modificar el CV porque la vacante ya no está abierta.");
		}

		var cv = await db.CvDocuments
			.AsNoTracking()
			.FirstOrDefaultAsync(c => c.Id == request.CvDocumentId && c.OwnerId == candidateId, ct);

		if (cv is null)
		{
			return CvNotFound();
		}

		if (application.CvDocumentId == cv.Id)
		{
			return Results.Ok(new CandidateApplicationResponse(
				application.Id,
				application.JobPosting.Id,
				application.JobPosting.PublicSlug,
				application.JobPosting.Title,
				application.JobPosting.CompanyName,
				cv.Id,
				cv.Label,
				application.Status,
				application.CreatedAt,
				application.UpdatedAt));
		}

		var exec = await AnalysisRunner.ExecuteOrGetCachedAsync(
			initiatedByUserId: application.JobPosting.OwnerId,
			audience: AnalysisAudience.Recruiter,
			inputs: BuildInputs(cv, application.JobPosting),
			forceReanalyze: false,
			executeAi: false,
			skipAiReason: PipelineRules.AwaitingRecruiterReview,
			db: db,
			scorer: scorer,
			semanticEvaluator: semanticEvaluator,
			ct: ct);

		application.CvDocumentId = cv.Id;
		application.LatestAnalysisRunId = exec.Run.Id;
		application.UpdatedAt = DateTimeOffset.UtcNow;

		await db.SaveChangesAsync(ct);

		var logger = loggerFactory.CreateLogger("Tamiz.Pipeline");
		logger.LogInformation(
			"Candidato {CandidateId} actualizó el CV de su postulación {ApplicationId}: cv={CvId}",
			candidateId, application.Id, cv.Id);

		return Results.Ok(new CandidateApplicationResponse(
			application.Id,
			application.JobPosting.Id,
			application.JobPosting.PublicSlug,
			application.JobPosting.Title,
			application.JobPosting.CompanyName,
			cv.Id,
			cv.Label,
			application.Status,
			application.CreatedAt,
			application.UpdatedAt));
	}

    private static async Task<IResult> BatchCreateApplicationsAsync(
        Guid jobId,
        BatchCreateApplicationsRequest request,
        ClaimsPrincipal principal,
        TamizDbContext db,
        IDeterministicScorer scorer,
        ISemanticEvaluator semanticEvaluator,
        ILoggerFactory loggerFactory,
        CancellationToken ct)
    {
        var recruiterId = principal.GetUserId();

        var job = await db.JobPostings
            .AsNoTracking()
            .FirstOrDefaultAsync(j =>
                j.Id == jobId &&
                j.OwnerId == recruiterId &&
                j.Kind == JobPostingKind.RecruiterVacancy, ct);

        if (job is null)
        {
            return VacancyNotFound();
        }

        var distinctCvIds = request.CvDocumentIds.Distinct().ToList();

        var ownedCvs = await db.CvDocuments
            .AsNoTracking()
            .Where(c => c.OwnerId == recruiterId && distinctCvIds.Contains(c.Id))
            .ToDictionaryAsync(c => c.Id, ct);

        var existingApps = await db.JobApplications
            .AsNoTracking()
            .Where(a => a.JobPostingId == job.Id && distinctCvIds.Contains(a.CvDocumentId))
            .ToDictionaryAsync(a => a.CvDocumentId, a => new { a.Id, a.Status, a.LatestAnalysisRunId }, ct);

        var results = new List<BatchApplicationItemResult>(distinctCvIds.Count);
        var createdCount = 0;
        var skippedCount = 0;
        var failedCount = 0;
        var batchTimer = Stopwatch.StartNew();

        // Procesamiento secuencial intencional: DbContext no es thread-safe y respeta el presupuesto de Vercel Functions.
        foreach (var cvId in distinctCvIds)
        {
            if (existingApps.TryGetValue(cvId, out var existing))
            {
                skippedCount++;
                results.Add(new BatchApplicationItemResult(
                    cvId, "AlreadyExists", existing.Id, existing.LatestAnalysisRunId, existing.Status, null, null, null,
                    "Este CV ya está postulado en la vacante."));
                continue;
            }

            if (!ownedCvs.TryGetValue(cvId, out var cv))
            {
                failedCount++;
                results.Add(new BatchApplicationItemResult(
                    cvId, "CvNotFound", null, null, null, null, null, null,
                    "No existe un CV propio accesible con ese identificador."));
                continue;
            }

            var withinAiBudget = batchTimer.Elapsed.TotalSeconds < PipelineRules.BatchAiBudgetSeconds;
            var executeAi = request.AnalyzeWithAi && withinAiBudget;
            var skipReason = request.AnalyzeWithAi
                ? PipelineRules.BatchTimeBudgetExceeded
                : SemanticFailureCodes.Disabled;

            var exec = await AnalysisRunner.ExecuteOrGetCachedAsync(
                initiatedByUserId: recruiterId,
                audience: AnalysisAudience.Recruiter,
                inputs: BuildInputs(cv, job),
                forceReanalyze: false,
                executeAi: executeAi,
                skipAiReason: skipReason,
                db: db,
                scorer: scorer,
                semanticEvaluator: semanticEvaluator,
                ct: ct);

            var now = DateTimeOffset.UtcNow;
            var application = new JobApplication
            {
                Id = Guid.NewGuid(),
                JobPostingId = job.Id,
                CvDocumentId = cv.Id,
                CandidateUserId = null,
                LatestAnalysisRunId = exec.Run.Id,
                Status = ApplicationStatus.New,
                CreatedAt = now,
                UpdatedAt = now
            };

            db.JobApplications.Add(application);

            try
            {
                await db.SaveChangesAsync(ct);
                createdCount++;
                results.Add(new BatchApplicationItemResult(
                    cvId,
                    "Created",
                    application.Id,
                    exec.Run.Id,
                    application.Status,
                    exec.Run.Status,
                    exec.Run.FinalScore,
                    exec.CacheHit,
                    executeAi || !request.AnalyzeWithAi || exec.CacheHit
                        ? null
                        : "Guardado con puntaje determinista por presupuesto de tiempo del lote; reintentable."));
            }
            catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
            {
                db.Entry(application).State = EntityState.Detached;
                skippedCount++;
                results.Add(new BatchApplicationItemResult(
                    cvId, "AlreadyExists", null, null, null, null, null, null,
                    "Este CV ya fue agregado a la vacante en paralelo."));
            }
        }

        batchTimer.Stop();

        var logger = loggerFactory.CreateLogger("Tamiz.Pipeline");
        logger.LogInformation(
            "Lote procesado en vacante {JobPostingId} por {RecruiterId}: requested={Total}, created={Created}, skipped={Skipped}, failed={Failed}, ms={Ms}",
            job.Id, recruiterId, distinctCvIds.Count, createdCount, skippedCount, failedCount, batchTimer.ElapsedMilliseconds);

        return Results.Ok(new BatchCreateApplicationsResponse(
            job.Id,
            distinctCvIds.Count,
            createdCount,
            skippedCount,
            failedCount,
            results));
    }

    private static async Task<IResult> ListRankingAsync(
        Guid jobId,
        ClaimsPrincipal principal,
        TamizDbContext db,
        [FromQuery] decimal? minScore = null,
        [FromQuery] ApplicationStatus? status = null,
        [FromQuery] bool? onlyMustHavesMet = null,
        [FromQuery] string sortBy = "score",
        [FromQuery] string sortDir = "desc",
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        CancellationToken ct = default)
    {
        if (minScore.HasValue && (minScore.Value < 0m || minScore.Value > 100m))
        {
            return Results.ValidationProblem(new Dictionary<string, string[]>
            {
                ["minScore"] = ["El filtro minScore debe estar entre 0 y 100."]
            });
        }

        var normalizedSortBy = sortBy.Trim().ToLowerInvariant();
        if (normalizedSortBy is not ("score" or "createdat" or "updatedat"))
        {
            return Results.ValidationProblem(new Dictionary<string, string[]>
            {
                ["sortBy"] = ["Valores permitidos: 'score', 'createdAt' o 'updatedAt'."]
            });
        }

        var normalizedSortDir = sortDir.Trim().ToLowerInvariant();
        if (normalizedSortDir is not ("asc" or "desc"))
        {
            return Results.ValidationProblem(new Dictionary<string, string[]>
            {
                ["sortDir"] = ["Valores permitidos: 'asc' o 'desc'."]
            });
        }

        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 50);

        var recruiterId = principal.GetUserId();
        var ownsVacancy = await db.JobPostings
            .AsNoTracking()
            .AnyAsync(j =>
                j.Id == jobId &&
                j.OwnerId == recruiterId &&
                j.Kind == JobPostingKind.RecruiterVacancy, ct);

        if (!ownsVacancy)
        {
            return VacancyNotFound();
        }

        var query = db.JobApplications
            .AsNoTracking()
            .Where(a => a.JobPostingId == jobId);

        if (status.HasValue)
        {
            query = query.Where(a => a.Status == status.Value);
        }

        if (minScore.HasValue)
        {
            query = query.Where(a =>
                a.LatestAnalysisRun != null && a.LatestAnalysisRun.FinalScore >= minScore.Value);
        }

        if (onlyMustHavesMet == true)
        {
            query = query.Where(a =>
                a.LatestAnalysisRun != null && a.LatestAnalysisRun.AllMustHavesMet);
        }

        var totalItems = await query.CountAsync(ct);

        query = (normalizedSortBy, normalizedSortDir) switch
        {
            ("createdat", "asc") => query.OrderBy(a => a.CreatedAt),
            ("createdat", "desc") => query.OrderByDescending(a => a.CreatedAt),
            ("updatedat", "asc") => query.OrderBy(a => a.UpdatedAt),
            ("updatedat", "desc") => query.OrderByDescending(a => a.UpdatedAt),
            ("score", "asc") => query
                .OrderBy(a => a.LatestAnalysisRun != null ? a.LatestAnalysisRun.FinalScore : 101m)
                .ThenByDescending(a => a.CreatedAt),
            _ => query
                .OrderByDescending(a => a.LatestAnalysisRun != null ? a.LatestAnalysisRun.FinalScore : -1m)
                .ThenByDescending(a => a.CreatedAt)
        };

        var rows = await query
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(a => new
            {
                a.Id,
                a.JobPostingId,
                a.CvDocumentId,
                CvLabel = a.CvDocument.Label,
                IsExternalUpload = a.CandidateUserId == null,
                a.Status,
                a.LatestAnalysisRunId,
                AnalysisStatus = a.LatestAnalysisRun != null ? (AnalysisStatus?)a.LatestAnalysisRun.Status : null,
                FailureReason = a.LatestAnalysisRun != null ? a.LatestAnalysisRun.FailureReason : null,
                DeterministicScore = a.LatestAnalysisRun != null ? (decimal?)a.LatestAnalysisRun.DeterministicScore : null,
                AiScore = a.LatestAnalysisRun != null ? a.LatestAnalysisRun.AiScore : null,
                FinalScore = a.LatestAnalysisRun != null ? (decimal?)a.LatestAnalysisRun.FinalScore : null,
                MustHavesMet = a.LatestAnalysisRun != null ? (int?)a.LatestAnalysisRun.MustHavesMet : null,
                MustHavesTotal = a.LatestAnalysisRun != null ? (int?)a.LatestAnalysisRun.MustHavesTotal : null,
                AllMustHavesMet = a.LatestAnalysisRun != null ? (bool?)a.LatestAnalysisRun.AllMustHavesMet : null,
                SemanticDetailJson = a.LatestAnalysisRun != null ? a.LatestAnalysisRun.SemanticDetail : null,
                NotesCount = a.Notes.Count,
                a.CreatedAt,
                a.UpdatedAt
            })
            .ToListAsync(ct);

        var items = rows.Select(r =>
        {
            var sem = AnalysisRunner.DeserializeSemantic(r.SemanticDetailJson);
            return new PipelineApplicationSummaryResponse(
                ApplicationId: r.Id,
                JobPostingId: r.JobPostingId,
                CvDocumentId: r.CvDocumentId,
                CvLabel: r.CvLabel,
                IsExternalUpload: r.IsExternalUpload,
                Status: r.Status,
                LatestAnalysisRunId: r.LatestAnalysisRunId,
                AnalysisStatus: r.AnalysisStatus,
                FailureReason: r.FailureReason,
                DeterministicScore: r.DeterministicScore,
                AiScore: r.AiScore,
                FinalScore: r.FinalScore,
                MustHavesMet: r.MustHavesMet,
                MustHavesTotal: r.MustHavesTotal,
                AllMustHavesMet: r.AllMustHavesMet,
                ExecutiveSummary: sem?.ExecutiveSummary,
                InterviewQuestionCount: sem?.InterviewQuestions.Count ?? 0,
                PossibleEquivalenceCount: sem?.PossibleMustHaveEquivalences.Count ?? 0,
                NotesCount: r.NotesCount,
                CreatedAt: r.CreatedAt,
                UpdatedAt: r.UpdatedAt);
        }).ToList();

        return Results.Ok(PagedResponse<PipelineApplicationSummaryResponse>.Create(items, page, pageSize, totalItems));
    }

    private static async Task<IResult> ApplyToPublicJobAsync(
        string slug,
        ApplyToPublicJobRequest request,
        ClaimsPrincipal principal,
        TamizDbContext db,
        IDeterministicScorer scorer,
        ISemanticEvaluator semanticEvaluator,
        ILoggerFactory loggerFactory,
        CancellationToken ct)
    {
        var normalizedSlug = JobContentHelper.NormalizeSlug(slug);
        if (!JobContentHelper.IsValidSlug(normalizedSlug))
        {
            return VacancyNotFound();
        }

        var job = await db.JobPostings
            .AsNoTracking()
            .FirstOrDefaultAsync(j =>
                j.Kind == JobPostingKind.RecruiterVacancy &&
                j.Status == JobPostingStatus.Open &&
                j.PublicSlug == normalizedSlug, ct);

        if (job is null)
        {
            return VacancyNotFound();
        }

        var candidateId = principal.GetUserId();
        var cv = await db.CvDocuments
            .AsNoTracking()
            .FirstOrDefaultAsync(c => c.Id == request.CvDocumentId && c.OwnerId == candidateId, ct);

        if (cv is null)
        {
            return CvNotFound();
        }

		var exists = await db.JobApplications
			.AsNoTracking()
			.AnyAsync(a => a.JobPostingId == job.Id && a.CandidateUserId == candidateId, ct);

		if (exists)
		{
			return Results.Problem(
				statusCode: StatusCodes.Status409Conflict,
				title: "Postulación duplicada",
				detail: "Ya te postulaste a esta vacante. Podés actualizar el CV enviado desde tu postulación.");
		}

        // La corrida pertenece al recruiter (Audiencia Recruiter) y no dispara IA automáticamente
        // para proteger la cuota del proveedor frente a postulaciones públicas masivas.
        var exec = await AnalysisRunner.ExecuteOrGetCachedAsync(
            initiatedByUserId: job.OwnerId,
            audience: AnalysisAudience.Recruiter,
            inputs: BuildInputs(cv, job),
            forceReanalyze: false,
            executeAi: false,
            skipAiReason: PipelineRules.AwaitingRecruiterReview,
            db: db,
            scorer: scorer,
            semanticEvaluator: semanticEvaluator,
            ct: ct);

        var now = DateTimeOffset.UtcNow;
        var application = new JobApplication
        {
            Id = Guid.NewGuid(),
            JobPostingId = job.Id,
            CvDocumentId = cv.Id,
            CandidateUserId = candidateId,
            LatestAnalysisRunId = exec.Run.Id,
            Status = ApplicationStatus.New,
            CreatedAt = now,
            UpdatedAt = now
        };

        db.JobApplications.Add(application);

        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            return Results.Problem(
                statusCode: StatusCodes.Status409Conflict,
                title: "Postulación duplicada",
                detail: "Ya te postulaste a esta vacante con esa misma versión de CV.");
        }

        var logger = loggerFactory.CreateLogger("Tamiz.Pipeline");
        logger.LogInformation(
            "Candidato {CandidateId} se postuló a vacante {JobPostingId}: application={ApplicationId}, cv={CvId}",
            candidateId, job.Id, application.Id, cv.Id);

        return Results.Created("/api/applications/mine", new CandidateApplicationResponse(
            application.Id,
            job.Id,
            job.PublicSlug,
            job.Title,
            job.CompanyName,
            cv.Id,
            cv.Label,
            application.Status,
            application.CreatedAt,
            application.UpdatedAt));
    }

    private static async Task<IResult> ListMyApplicationsAsync(
        ClaimsPrincipal principal,
        TamizDbContext db,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        CancellationToken ct = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 50);

        var candidateId = principal.GetUserId();
        var query = db.JobApplications
            .AsNoTracking()
            .Where(a => a.CandidateUserId == candidateId);

        var totalItems = await query.CountAsync(ct);

        var items = await query
            .OrderByDescending(a => a.CreatedAt)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(a => new CandidateApplicationResponse(
                a.Id,
                a.JobPostingId,
                a.JobPosting.PublicSlug,
                a.JobPosting.Title,
                a.JobPosting.CompanyName,
                a.CvDocumentId,
                a.CvDocument.Label,
                a.Status,
                a.CreatedAt,
                a.UpdatedAt))
            .ToListAsync(ct);

        return Results.Ok(PagedResponse<CandidateApplicationResponse>.Create(items, page, pageSize, totalItems));
    }

    private static async Task<IResult> GetApplicationDetailAsync(
        Guid applicationId,
        ClaimsPrincipal principal,
        TamizDbContext db,
        IDeterministicScorer scorer,
        CancellationToken ct)
    {
        var recruiterId = principal.GetUserId();

        var app = await db.JobApplications
            .AsNoTracking()
            .Include(a => a.JobPosting)
            .Include(a => a.CvDocument)
            .Include(a => a.LatestAnalysisRun)
            .FirstOrDefaultAsync(a =>
                a.Id == applicationId &&
                a.JobPosting.OwnerId == recruiterId &&
                a.JobPosting.Kind == JobPostingKind.RecruiterVacancy, ct);

        if (app is null)
        {
            return ApplicationNotFound();
        }

        var notes = await db.ApplicationNotes
            .AsNoTracking()
            .Where(n => n.JobApplicationId == app.Id)
            .OrderByDescending(n => n.CreatedAt)
            .Take(50)
            .Select(n => new ApplicationNoteResponse(n.Id, n.AuthorId, n.Author.FullName, n.Body, n.CreatedAt))
            .ToListAsync(ct);

        var latestAnalysis = app.LatestAnalysisRun is null
            ? null
            : AnalysisRunner.ToDetailResponse(app.LatestAnalysisRun, app.CvDocument.Label, app.JobPosting.Title, cacheHit: false, scorer);

        return Results.Ok(new PipelineApplicationDetailResponse(
            ApplicationId: app.Id,
            JobPostingId: app.JobPostingId,
            JobTitle: app.JobPosting.Title,
            CvDocumentId: app.CvDocumentId,
            CvLabel: app.CvDocument.Label,
            IsExternalUpload: app.CandidateUserId == null,
            CvSourceFormat: app.CvDocument.SourceFormat,
            CvPageCount: app.CvDocument.PageCount,
            CvExtractedText: app.CvDocument.ExtractedText,
            CvFormatWarnings: AnalysisRunner.DeserializeWarnings(app.CvDocument.FormatWarnings),
            Status: app.Status,
            LatestAnalysis: latestAnalysis,
            Notes: notes,
            CreatedAt: app.CreatedAt,
            UpdatedAt: app.UpdatedAt));
    }

    private static async Task<IResult> AnalyzeApplicationAsync(
        Guid applicationId,
        ClaimsPrincipal principal,
        TamizDbContext db,
        IDeterministicScorer scorer,
        ISemanticEvaluator semanticEvaluator,
        ILoggerFactory loggerFactory,
        [FromQuery] bool forceReanalyze = false,
        CancellationToken ct = default)
    {
        var recruiterId = principal.GetUserId();

        var app = await db.JobApplications
            .Include(a => a.JobPosting)
            .Include(a => a.CvDocument)
            .FirstOrDefaultAsync(a =>
                a.Id == applicationId &&
                a.JobPosting.OwnerId == recruiterId &&
                a.JobPosting.Kind == JobPostingKind.RecruiterVacancy, ct);

        if (app is null)
        {
            return ApplicationNotFound();
        }

        var exec = await AnalysisRunner.ExecuteOrGetCachedAsync(
            initiatedByUserId: recruiterId,
            audience: AnalysisAudience.Recruiter,
            inputs: BuildInputs(app.CvDocument, app.JobPosting),
            forceReanalyze: forceReanalyze,
            executeAi: true,
            skipAiReason: SemanticFailureCodes.Disabled,
            db: db,
            scorer: scorer,
            semanticEvaluator: semanticEvaluator,
            ct: ct);

        app.LatestAnalysisRunId = exec.Run.Id;
        app.UpdatedAt = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);

        var logger = loggerFactory.CreateLogger("Tamiz.Pipeline");
        logger.LogInformation(
            "Análisis ejecutado en postulación {ApplicationId} por {RecruiterId}: run={AnalysisRunId}, status={Status}, cacheHit={CacheHit}, finalScore={Score}",
            app.Id, recruiterId, exec.Run.Id, exec.Run.Status, exec.CacheHit, exec.Run.FinalScore);

        return Results.Ok(AnalysisRunner.ToDetailResponse(
            exec.Run, app.CvDocument.Label, app.JobPosting.Title, exec.CacheHit, scorer));
    }

    private static async Task<IResult> UpdateStatusAsync(
        Guid applicationId,
        UpdateApplicationStatusRequest request,
        ClaimsPrincipal principal,
        TamizDbContext db,
        ILoggerFactory loggerFactory,
        CancellationToken ct)
    {
        var recruiterId = principal.GetUserId();

        var app = await db.JobApplications
            .Include(a => a.JobPosting)
            .Include(a => a.CvDocument)
            .Include(a => a.LatestAnalysisRun)
            .FirstOrDefaultAsync(a =>
                a.Id == applicationId &&
                a.JobPosting.OwnerId == recruiterId &&
                a.JobPosting.Kind == JobPostingKind.RecruiterVacancy, ct);

        if (app is null)
        {
            return ApplicationNotFound();
        }

        if (!PipelineRules.TryParseStatus(request.Status, out var targetStatus))
        {
            return Results.ValidationProblem(new Dictionary<string, string[]>
            {
                ["Status"] = ["El estado debe ser 'New', 'Shortlisted', 'Interview', 'Rejected' o 'Hired'."]
            });
        }

        if (!PipelineRules.CanTransition(app.Status, targetStatus))
        {
            return Results.Problem(
                statusCode: StatusCodes.Status409Conflict,
                title: "Transición de estado inválida",
                detail: $"No se puede pasar una postulación de '{app.Status}' a '{targetStatus}'.");
        }

        var previous = app.Status;
        app.Status = targetStatus;
        app.UpdatedAt = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);

        var notesCount = await db.ApplicationNotes.CountAsync(n => n.JobApplicationId == app.Id, ct);
        var sem = AnalysisRunner.DeserializeSemantic(app.LatestAnalysisRun?.SemanticDetail);

        var logger = loggerFactory.CreateLogger("Tamiz.Pipeline");
        logger.LogInformation(
            "Estado de postulación {ApplicationId} actualizado por {RecruiterId}: {Previous} -> {Target}",
            app.Id, recruiterId, previous, targetStatus);

        return Results.Ok(new PipelineApplicationSummaryResponse(
            ApplicationId: app.Id,
            JobPostingId: app.JobPostingId,
            CvDocumentId: app.CvDocumentId,
            CvLabel: app.CvDocument.Label,
            IsExternalUpload: app.CandidateUserId == null,
            Status: app.Status,
            LatestAnalysisRunId: app.LatestAnalysisRunId,
            AnalysisStatus: app.LatestAnalysisRun?.Status,
            FailureReason: app.LatestAnalysisRun?.FailureReason,
            DeterministicScore: app.LatestAnalysisRun?.DeterministicScore,
            AiScore: app.LatestAnalysisRun?.AiScore,
            FinalScore: app.LatestAnalysisRun?.FinalScore,
            MustHavesMet: app.LatestAnalysisRun?.MustHavesMet,
            MustHavesTotal: app.LatestAnalysisRun?.MustHavesTotal,
            AllMustHavesMet: app.LatestAnalysisRun?.AllMustHavesMet,
            ExecutiveSummary: sem?.ExecutiveSummary,
            InterviewQuestionCount: sem?.InterviewQuestions.Count ?? 0,
            PossibleEquivalenceCount: sem?.PossibleMustHaveEquivalences.Count ?? 0,
            NotesCount: notesCount,
            CreatedAt: app.CreatedAt,
            UpdatedAt: app.UpdatedAt));
    }

    private static async Task<IResult> DeleteApplicationAsync(
        Guid applicationId,
        ClaimsPrincipal principal,
        TamizDbContext db,
        ILoggerFactory loggerFactory,
        CancellationToken ct)
    {
        var recruiterId = principal.GetUserId();

        var app = await db.JobApplications
            .FirstOrDefaultAsync(a =>
                a.Id == applicationId &&
                a.JobPosting.OwnerId == recruiterId &&
                a.JobPosting.Kind == JobPostingKind.RecruiterVacancy, ct);

        if (app is null)
        {
            return ApplicationNotFound();
        }

        db.JobApplications.Remove(app);
        await db.SaveChangesAsync(ct);

        var logger = loggerFactory.CreateLogger("Tamiz.Pipeline");
        logger.LogInformation("Postulación eliminada {ApplicationId} por {RecruiterId}", app.Id, recruiterId);

        return Results.NoContent();
    }

    private static async Task<IResult> ListNotesAsync(
        Guid applicationId,
        ClaimsPrincipal principal,
        TamizDbContext db,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        CancellationToken ct = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 50);

        var recruiterId = principal.GetUserId();
        var ownsApp = await db.JobApplications
            .AsNoTracking()
            .AnyAsync(a =>
                a.Id == applicationId &&
                a.JobPosting.OwnerId == recruiterId &&
                a.JobPosting.Kind == JobPostingKind.RecruiterVacancy, ct);

        if (!ownsApp)
        {
            return ApplicationNotFound();
        }

        var query = db.ApplicationNotes
            .AsNoTracking()
            .Where(n => n.JobApplicationId == applicationId);

        var totalItems = await query.CountAsync(ct);

        var items = await query
            .OrderByDescending(n => n.CreatedAt)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(n => new ApplicationNoteResponse(n.Id, n.AuthorId, n.Author.FullName, n.Body, n.CreatedAt))
            .ToListAsync(ct);

        return Results.Ok(PagedResponse<ApplicationNoteResponse>.Create(items, page, pageSize, totalItems));
    }

    private static async Task<IResult> CreateNoteAsync(
        Guid applicationId,
        CreateApplicationNoteRequest request,
        ClaimsPrincipal principal,
        TamizDbContext db,
        ILoggerFactory loggerFactory,
        CancellationToken ct)
    {
        var recruiterId = principal.GetUserId();

        var ownsApp = await db.JobApplications
            .AsNoTracking()
            .AnyAsync(a =>
                a.Id == applicationId &&
                a.JobPosting.OwnerId == recruiterId &&
                a.JobPosting.Kind == JobPostingKind.RecruiterVacancy, ct);

        if (!ownsApp)
        {
            return ApplicationNotFound();
        }

        var authorName = await db.Users
            .AsNoTracking()
            .Where(u => u.Id == recruiterId)
            .Select(u => u.FullName)
            .FirstAsync(ct);

        var note = new ApplicationNote
        {
            Id = Guid.NewGuid(),
            JobApplicationId = applicationId,
            AuthorId = recruiterId,
            Body = request.Body.Trim(),
            CreatedAt = DateTimeOffset.UtcNow
        };

        db.ApplicationNotes.Add(note);
        await db.SaveChangesAsync(ct);

        // Nunca loguear el contenido de notas privadas.
        var logger = loggerFactory.CreateLogger("Tamiz.Pipeline");
        logger.LogInformation("Nota privada creada {NoteId} en postulación {ApplicationId} por {RecruiterId}", note.Id, applicationId, recruiterId);

        return Results.Created(
            $"/api/applications/{applicationId}/notes",
            new ApplicationNoteResponse(note.Id, note.AuthorId, authorName, note.Body, note.CreatedAt));
    }

    private static async Task<IResult> DeleteNoteAsync(
        Guid applicationId,
        Guid noteId,
        ClaimsPrincipal principal,
        TamizDbContext db,
        ILoggerFactory loggerFactory,
        CancellationToken ct)
    {
        var recruiterId = principal.GetUserId();

        var note = await db.ApplicationNotes
            .FirstOrDefaultAsync(n =>
                n.Id == noteId &&
                n.JobApplicationId == applicationId &&
                n.JobApplication.JobPosting.OwnerId == recruiterId, ct);

        if (note is null)
        {
            return Results.Problem(
                statusCode: StatusCodes.Status404NotFound,
                title: "Nota no encontrada",
                detail: "No existe una nota accesible con ese identificador.");
        }

        db.ApplicationNotes.Remove(note);
        await db.SaveChangesAsync(ct);

        var logger = loggerFactory.CreateLogger("Tamiz.Pipeline");
        logger.LogInformation("Nota privada eliminada {NoteId} en postulación {ApplicationId} por {RecruiterId}", noteId, applicationId, recruiterId);

        return Results.NoContent();
    }

    private static AnalysisExecutionInputs BuildInputs(CvDocument cv, JobPosting job) =>
        new(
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
            job.NiceToHaveSkills);

    private static IResult VacancyNotFound() =>
        Results.Problem(
            statusCode: StatusCodes.Status404NotFound,
            title: "Vacante no encontrada",
            detail: "No existe una vacante accesible con ese identificador.");

    private static IResult CvNotFound() =>
        Results.Problem(
            statusCode: StatusCodes.Status404NotFound,
            title: "CV no encontrado",
            detail: "No existe un CV accesible con ese identificador.");

    private static IResult ApplicationNotFound() =>
        Results.Problem(
            statusCode: StatusCodes.Status404NotFound,
            title: "Postulación no encontrada",
            detail: "No existe una postulación accesible con ese identificador.");

    private static IResult DuplicateApplication() =>
        Results.Problem(
            statusCode: StatusCodes.Status409Conflict,
            title: "Postulación duplicada",
            detail: "Este CV ya está asociado a la vacante.");
}