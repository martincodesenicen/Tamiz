using Tamiz.Api.Domain.Enums;
using Tamiz.Api.Services.Parsing;

namespace Tamiz.Api.Features.Cvs;

public sealed record CreatePlainTextCvRequest(
    string Label,
    string Text);

public sealed record CvSummaryResponse(
    Guid Id,
    string Label,
    string OriginalFileName,
    CvSourceFormat SourceFormat,
    int SizeBytes,
    int? PageCount,
    string ContentHash,
    int WarningCount,
    DateTimeOffset CreatedAt);

public sealed record CvDetailResponse(
    Guid Id,
    string Label,
    string OriginalFileName,
    CvSourceFormat SourceFormat,
    int SizeBytes,
    int? PageCount,
    string ContentHash,
    string ExtractedText,
    IReadOnlyList<FormatWarning> FormatWarnings,
    bool IsDuplicateForOwner,
    DateTimeOffset CreatedAt);