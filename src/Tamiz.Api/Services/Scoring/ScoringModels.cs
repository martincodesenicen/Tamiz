namespace Tamiz.Api.Services.Scoring;

public sealed record SkillMatchItem(
    string Skill,
    bool Matched,
    string? MatchedAs,
    bool MatchedViaAlias);

public sealed record AppliedWeights(
    decimal MustHaveWeight,
    decimal NiceToHaveWeight,
    decimal KeywordsWeight);

public sealed record CombinedScoreResult(
    decimal RawCombinedScore,
    decimal FinalScore,
    bool MustHaveCapApplied,
    decimal? CapLimit,
    string? CapReason);

public sealed record DeterministicScoreResult(
    string ScoringVersion,
    decimal DeterministicScore,
    decimal FallbackFinalScore,
    bool MustHaveCapApplied,
    decimal? MustHaveCapLimit,
    decimal? MustHaveScore,
    decimal? NiceToHaveScore,
    decimal? KeywordScore,
    int MustHavesTotal,
    int MustHavesMet,
    bool AllMustHavesMet,
    int NiceToHaveTotal,
    int NiceToHaveMet,
    int KeywordsTotal,
    int KeywordsMet,
    AppliedWeights AppliedWeights,
    string KeywordExtractionMode,
    IReadOnlyList<SkillMatchItem> MustHaveMatches,
    IReadOnlyList<SkillMatchItem> NiceToHaveMatches,
    IReadOnlyList<SkillMatchItem> KeywordMatches);