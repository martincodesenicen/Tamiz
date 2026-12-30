using System.Security.Claims;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Npgsql;
using Tamiz.Api.Common.Pagination;
using Tamiz.Api.Common.Security;
using Tamiz.Api.Common.Text;
using Tamiz.Api.Common.Validation;
using Tamiz.Api.Domain.Entities;
using Tamiz.Api.Persistence;
using Tamiz.Api.Services.Parsing;

namespace Tamiz.Api.Features.Cvs;

public static class CvEndpoints
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    public static IEndpointRouteBuilder MapCvEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/cvs")
            .WithTags("CVs")
            .RequireAuthorization(AuthorizationPolicies.RequireCandidateOrRecruiter);

        group.MapPost("/upload", UploadAsync)
            .DisableAntiforgery()
            .Produces<CvDetailResponse>(StatusCodes.Status201Created)
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status422UnprocessableEntity)
            .WithSummary("Sube un CV (.pdf, .docx o .txt), valida firma y extrae texto en memoria.");

        group.MapPost("/text", CreateFromTextAsync)
            .AddEndpointFilter<ValidationFilter<CreatePlainTextCvRequest>>()
            .Produces<CvDetailResponse>(StatusCodes.Status201Created)
            .ProducesValidationProblem()
            .ProducesProblem(StatusCodes.Status422UnprocessableEntity)
            .WithSummary("Crea un CV a partir de texto plano pegado.");

        group.MapGet("", ListAsync)
            .Produces<PagedResponse<CvSummaryResponse>>(StatusCodes.Status200OK)
            .WithSummary("Lista de forma paginada los CVs del usuario autenticado.");

        group.MapGet("/{id:guid}", GetByIdAsync)
            .Produces<CvDetailResponse>(StatusCodes.Status200OK)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .WithSummary("Obtiene el detalle, texto extraído y advertencias ATS de un CV propio.");

        group.MapDelete("/{id:guid}", DeleteAsync)
            .Produces(StatusCodes.Status204NoContent)
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict)
            .WithSummary("Elimina un CV propio si no está referenciado por postulaciones.");

        return app;
    }

    private static async Task<IResult> UploadAsync(
        IFormFile? file,
        [FromForm] string? label,
        ClaimsPrincipal principal,
        TamizDbContext db,
        ICvTextExtractor extractor,
        IOptions<CvProcessingOptions> options,
        ILoggerFactory loggerFactory,
        CancellationToken ct)
    {
        if (file is null)
        {
            return Results.Problem(
                statusCode: StatusCodes.Status400BadRequest,
                title: "Archivo requerido",
                detail: "Enviá el archivo en el campo 'file' mediante multipart/form-data.");
        }

        if (file.Length == 0)
        {
            return Results.Problem(
                statusCode: StatusCodes.Status400BadRequest,
                title: "Archivo vacío",
                detail: "El archivo enviado no contiene bytes.");
        }

        if (file.Length > options.Value.MaxFileSizeBytes)
        {
            return Results.Problem(
                statusCode: StatusCodes.Status400BadRequest,
                title: "Archivo demasiado grande",
                detail: $"El tamaño máximo permitido es {options.Value.MaxFileSizeBytes / (1024 * 1024)} MB.");
        }

        var safeFileName = TextNormalizer.SanitizeFileName(file.FileName, "cv.bin");
        var resolvedLabel = ResolveLabel(label, Path.GetFileNameWithoutExtension(safeFileName));

        if (resolvedLabel.Length > 150)
        {
            return Results.ValidationProblem(new Dictionary<string, string[]>
            {
                ["label"] = ["La etiqueta no puede superar los 150 caracteres."]
            });
        }

        byte[] content;
        using (var ms = new MemoryStream((int)file.Length))
        {
            await file.CopyToAsync(ms, ct);
            content = ms.ToArray();
        }

        ExtractedCvResult extracted;
        try
        {
            extracted = extractor.ExtractFromFile(content, safeFileName);
        }
        catch (InvalidDocumentException ex)
        {
            return ToDocumentErrorResult(ex);
        }

        var logger = loggerFactory.CreateLogger("Tamiz.Cvs");
        var ownerId = principal.GetUserId();

        return await PersistCvAsync(
            ownerId,
            resolvedLabel,
            safeFileName,
            content.Length,
            extracted,
            db,
            logger,
            ct);
    }

    private static async Task<IResult> CreateFromTextAsync(
        CreatePlainTextCvRequest request,
        ClaimsPrincipal principal,
        TamizDbContext db,
        ICvTextExtractor extractor,
        ILoggerFactory loggerFactory,
        CancellationToken ct)
    {
        ExtractedCvResult extracted;
        try
        {
            extracted = extractor.ExtractFromPlainText(request.Text);
        }
        catch (InvalidDocumentException ex)
        {
            return ToDocumentErrorResult(ex);
        }

        var logger = loggerFactory.CreateLogger("Tamiz.Cvs");
        var ownerId = principal.GetUserId();
        var sizeBytes = Encoding.UTF8.GetByteCount(request.Text);

        return await PersistCvAsync(
            ownerId,
            request.Label.Trim(),
            "pasted-cv.txt",
            sizeBytes,
            extracted,
            db,
            logger,
            ct);
    }

    private static async Task<IResult> ListAsync(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        ClaimsPrincipal principal = null!,
        TamizDbContext db = null!,
        CancellationToken ct = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 50);

        var ownerId = principal.GetUserId();

        var baseQuery = db.CvDocuments
            .AsNoTracking()
            .Where(c => c.OwnerId == ownerId);

        var totalItems = await baseQuery.CountAsync(ct);

        var rawItems = await baseQuery
            .OrderByDescending(c => c.CreatedAt)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(c => new
            {
                c.Id,
                c.Label,
                c.OriginalFileName,
                c.SourceFormat,
                c.SizeBytes,
                c.PageCount,
                c.ContentHash,
                c.FormatWarnings,
                c.CreatedAt
            })
            .ToListAsync(ct);

        var items = rawItems.Select(c => new CvSummaryResponse(
            c.Id,
            c.Label,
            c.OriginalFileName,
            c.SourceFormat,
            c.SizeBytes,
            c.PageCount,
            c.ContentHash,
            DeserializeWarnings(c.FormatWarnings).Count,
            c.CreatedAt)).ToList();

        return Results.Ok(PagedResponse<CvSummaryResponse>.Create(items, page, pageSize, totalItems));
    }

    private static async Task<IResult> GetByIdAsync(
        Guid id,
        ClaimsPrincipal principal,
        TamizDbContext db,
        CancellationToken ct)
    {
        var ownerId = principal.GetUserId();

        var doc = await db.CvDocuments
            .AsNoTracking()
            .FirstOrDefaultAsync(c => c.Id == id && c.OwnerId == ownerId, ct);

        if (doc is null)
        {
            return Results.Problem(
                statusCode: StatusCodes.Status404NotFound,
                title: "CV no encontrado",
                detail: "No existe un CV con ese identificador accesible por tu cuenta.");
        }

        var isDuplicate = await db.CvDocuments
            .AsNoTracking()
            .AnyAsync(c => c.OwnerId == ownerId && c.ContentHash == doc.ContentHash && c.Id != doc.Id, ct);

        return Results.Ok(ToDetailResponse(doc, isDuplicate));
    }

    private static async Task<IResult> DeleteAsync(
        Guid id,
        ClaimsPrincipal principal,
        TamizDbContext db,
        ILoggerFactory loggerFactory,
        CancellationToken ct)
    {
        var ownerId = principal.GetUserId();

        var doc = await db.CvDocuments
            .FirstOrDefaultAsync(c => c.Id == id && c.OwnerId == ownerId, ct);

        if (doc is null)
        {
            return Results.Problem(
                statusCode: StatusCodes.Status404NotFound,
                title: "CV no encontrado",
                detail: "No existe un CV con ese identificador accesible por tu cuenta.");
        }

        db.CvDocuments.Remove(doc);

        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.ForeignKeyViolation })
        {
            return Results.Problem(
                statusCode: StatusCodes.Status409Conflict,
                title: "CV en uso",
                detail: "No se puede eliminar este CV porque está asociado a una o más postulaciones.");
        }

        var logger = loggerFactory.CreateLogger("Tamiz.Cvs");
        logger.LogInformation("CV eliminado {CvDocumentId} por usuario {OwnerId}", doc.Id, ownerId);

        return Results.NoContent();
    }

    private static async Task<IResult> PersistCvAsync(
        Guid ownerId,
        string label,
        string safeFileName,
        int sizeBytes,
        ExtractedCvResult extracted,
        TamizDbContext db,
        ILogger logger,
        CancellationToken ct)
    {
        var isDuplicateForOwner = await db.CvDocuments
            .AsNoTracking()
            .AnyAsync(c => c.OwnerId == ownerId && c.ContentHash == extracted.ContentHash, ct);

        var doc = new CvDocument
        {
            Id = Guid.NewGuid(),
            OwnerId = ownerId,
            Label = label,
            OriginalFileName = safeFileName,
            SourceFormat = extracted.SourceFormat,
            SizeBytes = sizeBytes,
            PageCount = extracted.PageCount,
            ContentHash = extracted.ContentHash,
            ExtractedText = extracted.ExtractedText,
            StoragePath = null,
            FormatWarnings = JsonSerializer.Serialize(extracted.Warnings, JsonOptions),
            CreatedAt = DateTimeOffset.UtcNow
        };

        db.CvDocuments.Add(doc);
        await db.SaveChangesAsync(ct);

        // Nunca loguear texto extraído, nombre real de archivo ni datos de contacto.
        logger.LogInformation(
            "CV procesado {CvDocumentId} para usuario {OwnerId}: formato={Format}, bytes={SizeBytes}, paginas={PageCount}, warnings={WarningCount}",
            doc.Id,
            ownerId,
            doc.SourceFormat,
            doc.SizeBytes,
            doc.PageCount,
            extracted.Warnings.Count);

        return Results.Created($"/api/cvs/{doc.Id}", ToDetailResponse(doc, isDuplicateForOwner));
    }

    private static string ResolveLabel(string? explicitLabel, string? fileNameWithoutExt)
    {
        if (!string.IsNullOrWhiteSpace(explicitLabel))
        {
            return explicitLabel.Trim();
        }

        var fallback = string.IsNullOrWhiteSpace(fileNameWithoutExt) ? "CV sin título" : fileNameWithoutExt.Trim();
        return fallback.Length > 150 ? fallback[..150] : fallback;
    }

    private static IResult ToDocumentErrorResult(InvalidDocumentException ex)
    {
        var statusCode = ex.ErrorCode is "EMPTY_OR_SCANNED_PDF" or "INSUFFICIENT_TEXT"
            ? StatusCodes.Status422UnprocessableEntity
            : StatusCodes.Status400BadRequest;

        return Results.Problem(
            statusCode: statusCode,
            title: "Documento inválido o no procesable",
            detail: ex.Message,
            extensions: new Dictionary<string, object?>
            {
                ["errorCode"] = ex.ErrorCode,
                ["warnings"] = ex.Warnings
            });
    }

    private static CvDetailResponse ToDetailResponse(CvDocument doc, bool isDuplicateForOwner) =>
        new(
            doc.Id,
            doc.Label,
            doc.OriginalFileName,
            doc.SourceFormat,
            doc.SizeBytes,
            doc.PageCount,
            doc.ContentHash,
            doc.ExtractedText,
            DeserializeWarnings(doc.FormatWarnings),
            isDuplicateForOwner,
            doc.CreatedAt);

    private static IReadOnlyList<FormatWarning> DeserializeWarnings(string json)
    {
        if (string.IsNullOrWhiteSpace(json))
        {
            return [];
        }

        return JsonSerializer.Deserialize<List<FormatWarning>>(json, JsonOptions) ?? [];
    }
}