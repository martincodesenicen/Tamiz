using Tamiz.Api.Domain.Enums;
using Tamiz.Api.Features.Analyses;
using Tamiz.Api.Services.Parsing;

namespace Tamiz.Api.Features.Pipeline;

public sealed record CreateApplicationRequest(
    Guid CvDocumentId,
    bool AnalyzeWithAi = true);

public sealed record BatchCreateApplicationsRequest(
    IReadOnlyList<Guid> CvDocumentIds,
    bool AnalyzeWithAi = true);

public sealed record BatchApplicationItemResult(
    Guid CvDocumentId,
    string Outcome,
    Guid? ApplicationId,
    Guid? AnalysisRunId,
    ApplicationStatus? ApplicationStatus,
    AnalysisStatus? AnalysisStatus,
    decimal? FinalScore,
    bool? CacheHit,
    string? Message);

public sealed record BatchCreateApplicationsResponse(
    Guid JobPostingId,
    int TotalRequested,
    int CreatedCount,
    int SkippedCount,
    int FailedCount,
    IReadOnlyList<BatchApplicationItemResult> Items);

public sealed record ApplyToPublicJobRequest(Guid CvDocumentId);

public sealed record CandidateApplicationResponse(
    Guid ApplicationId,
    Guid JobPostingId,
    string? PublicSlug,
    string JobTitle,
    string? CompanyName,
    Guid CvDocumentId,
    string CvLabel,
    ApplicationStatus Status,
    DateTimeOffset AppliedAt,
    DateTimeOffset UpdatedAt);

public sealed record UpdateApplicationStatusRequest(string Status);

public sealed record CreateApplicationNoteRequest(string Body);

public sealed record ApplicationNoteResponse(
    Guid Id,
    Guid AuthorId,
    string AuthorName,
    string Body,
    DateTimeOffset CreatedAt);

public sealed record PipelineApplicationSummaryResponse(
    Guid ApplicationId,
    Guid JobPostingId,
    Guid CvDocumentId,
    string CvLabel,
    bool IsExternalUpload,
    ApplicationStatus Status,
    Guid? LatestAnalysisRunId,
    AnalysisStatus? AnalysisStatus,
    string? FailureReason,
    decimal? DeterministicScore,
    decimal? AiScore,
    decimal? FinalScore,
    int? MustHavesMet,
    int? MustHavesTotal,
    bool? AllMustHavesMet,
    string? ExecutiveSummary,
    int InterviewQuestionCount,
    int PossibleEquivalenceCount,
    int NotesCount,
    DateTimeOffset CreatedAt,
    DateTimeOffset UpdatedAt);

public sealed record PipelineApplicationDetailResponse(
    Guid ApplicationId,
    Guid JobPostingId,
    string JobTitle,
    Guid CvDocumentId,
    string CvLabel,
    bool IsExternalUpload,
    CvSourceFormat CvSourceFormat,
    int? CvPageCount,
    string CvExtractedText,
    IReadOnlyList<FormatWarning> CvFormatWarnings,
    ApplicationStatus Status,
    AnalysisDetailResponse? LatestAnalysis,
    IReadOnlyList<ApplicationNoteResponse> Notes,
    DateTimeOffset CreatedAt,
    DateTimeOffset UpdatedAt);