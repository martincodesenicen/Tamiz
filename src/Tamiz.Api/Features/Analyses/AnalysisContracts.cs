using Tamiz.Api.Domain.Enums;
using Tamiz.Api.Services.Ai;
using Tamiz.Api.Services.Scoring;

namespace Tamiz.Api.Features.Analyses;

public sealed record DeterministicPreviewRequest(
    Guid CvDocumentId,
    Guid JobPostingId);

public sealed record DeterministicPreviewResponse(
    Guid CvDocumentId,
    Guid JobPostingId,
    string CvContentHash,
    string JobContentHash,
    DeterministicScoreResult Result);

public sealed record CreateAnalysisRequest(
    Guid CvDocumentId,
    Guid JobPostingId,
    bool ForceReanalyze = false);

public sealed record AnalysisSummaryResponse(
    Guid Id,
    AnalysisAudience Audience,
    AnalysisStatus Status,
    string? FailureReason,
    Guid CvDocumentId,
    string CvLabel,
    Guid JobPostingId,
    string JobTitle,
    decimal DeterministicScore,
    decimal? AiScore,
    decimal FinalScore,
    int MustHavesMet,
    int MustHavesTotal,
    bool AllMustHavesMet,
    string ScoringVersion,
    string PromptVersion,
    string? ModelName,
    DateTimeOffset CreatedAt);

public sealed record AnalysisDetailResponse(
    Guid Id,
    bool CacheHit,
    AnalysisAudience Audience,
    AnalysisStatus Status,
    string? FailureReason,
    Guid CvDocumentId,
    string CvLabel,
    Guid JobPostingId,
    string JobTitle,
    string CacheKey,
    decimal DeterministicScore,
    decimal? AiScore,
    decimal RawCombinedScore,
    decimal FinalScore,
    bool MustHaveCapApplied,
    decimal? MustHaveCapLimit,
    string? MustHaveCapReason,
    int MustHavesMet,
    int MustHavesTotal,
    bool AllMustHavesMet,
    string ScoringVersion,
    string PromptVersion,
    string? ModelName,
    int? InputTokens,
    int? OutputTokens,
    int? DurationMs,
    DeterministicScoreResult DeterministicDetail,
    SemanticDetail? SemanticDetail,
    DateTimeOffset CreatedAt);