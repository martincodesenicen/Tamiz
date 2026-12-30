using Tamiz.Api.Domain.Enums;
using Tamiz.Api.Services.Parsing;
using Tamiz.Api.Services.Scoring;

namespace Tamiz.Api.Services.Ai;

public static class SemanticFailureCodes
{
    public const string Disabled = "AI_DISABLED";
    public const string NotConfigured = "AI_NOT_CONFIGURED";
    public const string Timeout = "AI_TIMEOUT";
    public const string RateLimited = "AI_RATE_LIMITED";
    public const string ProviderError = "AI_PROVIDER_ERROR";
    public const string InvalidResponse = "AI_INVALID_RESPONSE";
    public const string SchemaInvalid = "AI_SCHEMA_INVALID";
    public const string BlockedOrTruncated = "AI_BLOCKED_OR_TRUNCATED";
}

public sealed class AiProviderException(string errorCode, string message, Exception? inner = null)
    : Exception(message, inner)
{
    public string ErrorCode { get; } = errorCode;
}

public sealed record SemanticSubScores(
    decimal TechnicalEquivalence, // 0..40
    decimal EvidenceDepth,        // 0..35
    decimal RoleCoherence)        // 0..25
{
    public decimal Total => Math.Clamp(
        Math.Round(TechnicalEquivalence + EvidenceDepth + RoleCoherence, 2, MidpointRounding.AwayFromZero),
        0m,
        100m);
}

public sealed record PossibleMustHaveEquivalence(
    string MissingSkill,
    string EquivalentInCv,
    string EvidenceQuote,
    string Confidence);

public sealed record AchievementRewrite(
    string OriginalExcerpt,
    string SuggestedRewrite,
    string Rationale);

public sealed record InterviewQuestionSuggestion(
    string Question,
    string GapOrFocus);

public sealed record SemanticDetail(
    SemanticSubScores SubScores,
    IReadOnlyList<PossibleMustHaveEquivalence> PossibleMustHaveEquivalences,
    IReadOnlyList<string> ReadabilityNotes,
    // Campos exclusivos de Candidate
    IReadOnlyList<string> ImprovementSuggestions,
    IReadOnlyList<AchievementRewrite> AchievementRewrites,
    // Campos exclusivos de Recruiter
    string? ExecutiveSummary,
    IReadOnlyList<InterviewQuestionSuggestion> InterviewQuestions);

public sealed record SemanticEvaluationRequest(
    AnalysisAudience Audience,
    string CvExtractedText,
    IReadOnlyList<FormatWarning> CvFormatWarnings,
    string JobTitle,
    string JobRawDescription,
    IReadOnlyList<string> MustHaveSkills,
    IReadOnlyList<string> NiceToHaveSkills,
    DeterministicScoreResult DeterministicResult);

public sealed record SemanticEvaluationOutcome(
    bool IsSuccess,
    AnalysisStatus TargetStatus,
    string? FailureReason,
    decimal? AiScore,
    SemanticDetail? Detail,
    string PromptVersion,
    string? ModelName,
    int? InputTokens,
    int? OutputTokens,
    int DurationMs)
{
    public static SemanticEvaluationOutcome Succeeded(
        SemanticDetail detail,
        string promptVersion,
        string? modelName,
        int? inputTokens,
        int? outputTokens,
        int durationMs) =>
        new(
            IsSuccess: true,
            TargetStatus: AnalysisStatus.Completed,
            FailureReason: null,
            AiScore: detail.SubScores.Total,
            Detail: detail,
            PromptVersion: promptVersion,
            ModelName: modelName,
            InputTokens: inputTokens,
            OutputTokens: outputTokens,
            DurationMs: durationMs);

    public static SemanticEvaluationOutcome Failed(
        AnalysisStatus fallbackStatus,
        string failureCode,
        string promptVersion,
        string? modelName,
        int? inputTokens,
        int? outputTokens,
        int durationMs) =>
        new(
            IsSuccess: false,
            TargetStatus: fallbackStatus,
            FailureReason: failureCode,
            AiScore: null,
            Detail: null,
            PromptVersion: promptVersion,
            ModelName: modelName,
            InputTokens: inputTokens,
            OutputTokens: outputTokens,
            DurationMs: durationMs);
}