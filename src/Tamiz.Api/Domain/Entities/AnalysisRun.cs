using Tamiz.Api.Domain.Enums;

namespace Tamiz.Api.Domain.Entities;

public sealed class AnalysisRun
{
    public Guid Id { get; set; }
    public Guid InitiatedByUserId { get; set; }
    public User InitiatedByUser { get; set; } = null!;

    public AnalysisAudience Audience { get; set; }

    public Guid CvDocumentId { get; set; }
    public CvDocument CvDocument { get; set; } = null!;

    public Guid JobPostingId { get; set; }
    public JobPosting JobPosting { get; set; } = null!;

    public string CacheKey { get; set; } = string.Empty;
    public AnalysisStatus Status { get; set; }
    public string? FailureReason { get; set; }

    public decimal DeterministicScore { get; set; }
    public decimal? AiScore { get; set; }
    public decimal RawCombinedScore { get; set; }
    public decimal FinalScore { get; set; }

    public int MustHavesTotal { get; set; }
    public int MustHavesMet { get; set; }
    public bool AllMustHavesMet { get; set; }

    public string ScoringVersion { get; set; } = string.Empty;
    public string PromptVersion { get; set; } = string.Empty;
    public string? ModelName { get; set; }
    public int? InputTokens { get; set; }
    public int? OutputTokens { get; set; }
    public int? DurationMs { get; set; }

    public string DeterministicDetail { get; set; } = "{}";
    public string? SemanticDetail { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
}