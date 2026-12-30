using Microsoft.Extensions.Options;
using Tamiz.Api.Common.Text;

namespace Tamiz.Api.Services.Scoring;

public interface IDeterministicScorer
{
    string ScoringVersion { get; }

    DeterministicScoreResult Score(
        string cvExtractedText,
        string jobRawDescription,
        IReadOnlyList<string> mustHaveSkills,
        IReadOnlyList<string> niceToHaveSkills);

    CombinedScoreResult CombineWithAi(
        decimal deterministicScore,
        decimal? aiScore,
        int mustHavesTotal,
        int mustHavesMet);
}

public sealed class DeterministicScorer(IOptions<ScoringOptions> options) : IDeterministicScorer
{
    private readonly ScoringOptions _options = options.Value;

    public string ScoringVersion => _options.ScoringVersion;

    public DeterministicScoreResult Score(
        string cvExtractedText,
        string jobRawDescription,
        IReadOnlyList<string> mustHaveSkills,
        IReadOnlyList<string> niceToHaveSkills)
    {
        // Redacta emails, teléfonos y URLs antes de matchear para evitar sesgos o falsos matches en URLs.
        var safeCvText = SkillMatcher.NormalizeForMatching(PiiRedactor.Redact(cvExtractedText));
        var normalizedJobDescription = SkillMatcher.NormalizeForMatching(PiiRedactor.Redact(jobRawDescription));

        var cleanMustHaves = DeduplicateSkills(mustHaveSkills);
        var cleanNiceToHaves = DeduplicateSkills(niceToHaveSkills);

        var (keywords, extractionMode) = SkillMatcher.ExtractDescriptionKeywords(
            normalizedJobDescription,
            cleanMustHaves,
            cleanNiceToHaves,
            _options.MaxDescriptionKeywords,
            _options.MaxFallbackKeywords);

        var mustHaveMatches = cleanMustHaves
            .Select(skill => SkillMatcher.MatchSkill(safeCvText, skill))
            .ToList();

        var niceToHaveMatches = cleanNiceToHaves
            .Select(skill => SkillMatcher.MatchSkill(safeCvText, skill))
            .ToList();

        var keywordMatches = keywords
            .Select(keyword => SkillMatcher.MatchSkill(safeCvText, keyword))
            .ToList();

        var mustHavesMet = mustHaveMatches.Count(m => m.Matched);
        var niceToHaveMet = niceToHaveMatches.Count(m => m.Matched);
        var keywordsMet = keywordMatches.Count(m => m.Matched);

        decimal? mustHaveScore = mustHaveMatches.Count == 0
            ? null
            : RoundScore(mustHavesMet * 100m / mustHaveMatches.Count);

        decimal? niceToHaveScore = niceToHaveMatches.Count == 0
            ? null
            : RoundScore(niceToHaveMet * 100m / niceToHaveMatches.Count);

        decimal? keywordScore = keywordMatches.Count == 0
            ? null
            : RoundScore(keywordsMet * 100m / keywordMatches.Count);

        var weights = ComputeEffectiveWeights(
            hasMustHaves: mustHaveScore.HasValue,
            hasNiceToHaves: niceToHaveScore.HasValue,
            hasKeywords: keywordScore.HasValue);

        var deterministicScore = RoundScore(
            (mustHaveScore ?? 0m) * weights.MustHaveWeight +
            (niceToHaveScore ?? 0m) * weights.NiceToHaveWeight +
            (keywordScore ?? 0m) * weights.KeywordsWeight);

        var combinedFallback = CombineWithAi(
            deterministicScore,
            aiScore: null,
            mustHaveMatches.Count,
            mustHavesMet);

        return new DeterministicScoreResult(
            ScoringVersion: _options.ScoringVersion,
            DeterministicScore: deterministicScore,
            FallbackFinalScore: combinedFallback.FinalScore,
            MustHaveCapApplied: combinedFallback.MustHaveCapApplied,
            MustHaveCapLimit: combinedFallback.CapLimit,
            MustHaveScore: mustHaveScore,
            NiceToHaveScore: niceToHaveScore,
            KeywordScore: keywordScore,
            MustHavesTotal: mustHaveMatches.Count,
            MustHavesMet: mustHavesMet,
            AllMustHavesMet: mustHavesMet == mustHaveMatches.Count,
            NiceToHaveTotal: niceToHaveMatches.Count,
            NiceToHaveMet: niceToHaveMet,
            KeywordsTotal: keywordMatches.Count,
            KeywordsMet: keywordsMet,
            AppliedWeights: new AppliedWeights(
                Math.Round(weights.MustHaveWeight, 4, MidpointRounding.AwayFromZero),
                Math.Round(weights.NiceToHaveWeight, 4, MidpointRounding.AwayFromZero),
                Math.Round(weights.KeywordsWeight, 4, MidpointRounding.AwayFromZero)),
            KeywordExtractionMode: extractionMode,
            MustHaveMatches: mustHaveMatches,
            NiceToHaveMatches: niceToHaveMatches,
            KeywordMatches: keywordMatches);
    }

    public CombinedScoreResult CombineWithAi(
        decimal deterministicScore,
        decimal? aiScore,
        int mustHavesTotal,
        int mustHavesMet)
    {
        var clampedDet = Math.Clamp(deterministicScore, 0m, 100m);

        decimal rawCombined;
        if (aiScore.HasValue)
        {
            var clampedAi = Math.Clamp(aiScore.Value, 0m, 100m);
            rawCombined = RoundScore(
                clampedDet * _options.DeterministicBlendWeight +
                clampedAi * _options.AiBlendWeight);
        }
        else
        {
            rawCombined = RoundScore(clampedDet);
        }

        var missingMustHaves = Math.Max(0, mustHavesTotal - mustHavesMet);
        if (mustHavesTotal == 0 || missingMustHaves == 0)
        {
            return new CombinedScoreResult(rawCombined, rawCombined, false, null, null);
        }

        var capLimit = missingMustHaves == 1
            ? _options.SingleMissingMustHaveCap
            : _options.MultipleMissingMustHaveCap;

        var capApplied = rawCombined > capLimit;
        var finalScore = capApplied ? capLimit : rawCombined;
        var reason = missingMustHaves == 1
            ? $"Tope de {capLimit:0} pts por 1 requisito obligatorio faltante."
            : $"Tope de {capLimit:0} pts por {missingMustHaves} requisitos obligatorios faltantes.";

        return new CombinedScoreResult(rawCombined, RoundScore(finalScore), capApplied, capLimit, reason);
    }

    private AppliedWeights ComputeEffectiveWeights(
        bool hasMustHaves,
        bool hasNiceToHaves,
        bool hasKeywords)
    {
        var m = hasMustHaves ? _options.MustHaveWeight : 0m;
        var n = hasNiceToHaves ? _options.NiceToHaveWeight : 0m;
        var k = hasKeywords ? _options.KeywordsWeight : 0m;

        var total = m + n + k;
        if (total == 0m)
        {
            return new AppliedWeights(0m, 0m, 0m);
        }

        // Con Must+Keywords sin Nice (0.60 y 0.15) se redistribuye exacto a 0.80 / 0.20.
        return new AppliedWeights(m / total, n / total, k / total);
    }

    private static List<string> DeduplicateSkills(IReadOnlyList<string> skills)
    {
        var result = new List<string>();
        var seen = new HashSet<string>(StringComparer.Ordinal);

        foreach (var skill in skills)
        {
            if (string.IsNullOrWhiteSpace(skill))
            {
                continue;
            }

            var key = SkillMatcher.NormalizeForMatching(skill);
            if (key.Length > 0 && seen.Add(key))
            {
                result.Add(skill.Trim());
            }
        }

        return result;
    }

    private static decimal RoundScore(decimal value) =>
        Math.Clamp(Math.Round(value, 2, MidpointRounding.AwayFromZero), 0m, 100m);
}