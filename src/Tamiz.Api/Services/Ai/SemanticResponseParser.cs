using System.Text.Json;
using Tamiz.Api.Domain.Enums;
using Tamiz.Api.Services.Scoring;

namespace Tamiz.Api.Services.Ai;

public sealed record ParsedSemanticResult(
    bool IsSuccess,
    string? ErrorCode,
    SemanticDetail? Detail);

public static class SemanticResponseParser
{
    public static ParsedSemanticResult ParseAndValidate(
        string? rawText,
        AnalysisAudience audience,
        IReadOnlyList<string> missingMustHaveSkills)
    {
        if (string.IsNullOrWhiteSpace(rawText))
        {
            return new ParsedSemanticResult(false, SemanticFailureCodes.InvalidResponse, null);
        }

        var jsonText = StripMarkdownCodeFence(rawText.Trim());

        JsonDocument doc;
        try
        {
            doc = JsonDocument.Parse(jsonText);
        }
        catch (JsonException)
        {
            return new ParsedSemanticResult(false, SemanticFailureCodes.InvalidResponse, null);
        }

        using (doc)
        {
            var root = doc.RootElement;
            if (root.ValueKind != JsonValueKind.Object)
            {
                return new ParsedSemanticResult(false, SemanticFailureCodes.InvalidResponse, null);
            }

            if (!TryReadBoundedDecimal(root, "technicalEquivalenceScore", 0m, 40m, out var eq) ||
                !TryReadBoundedDecimal(root, "evidenceDepthScore", 0m, 35m, out var depth) ||
                !TryReadBoundedDecimal(root, "roleCoherenceScore", 0m, 25m, out var coherence))
            {
                return new ParsedSemanticResult(false, SemanticFailureCodes.SchemaInvalid, null);
            }

            var subScores = new SemanticSubScores(eq, depth, coherence);
            var equivalences = ParseEquivalences(root, missingMustHaveSkills);
            var readabilityNotes = ReadStringList(root, "readabilityNotes", maxItems: 5, maxLength: 300);

            if (audience == AnalysisAudience.Candidate)
            {
                var suggestions = ReadStringList(root, "improvementSuggestions", maxItems: 6, maxLength: 400);
                if (suggestions.Count == 0)
                {
                    return new ParsedSemanticResult(false, SemanticFailureCodes.SchemaInvalid, null);
                }

                var rewrites = ParseRewrites(root);
                return new ParsedSemanticResult(
                    true,
                    null,
                    new SemanticDetail(
                        SubScores: subScores,
                        PossibleMustHaveEquivalences: equivalences,
                        ReadabilityNotes: readabilityNotes,
                        ImprovementSuggestions: suggestions,
                        AchievementRewrites: rewrites,
                        ExecutiveSummary: null,
                        InterviewQuestions: []));
            }

            var executiveSummary = ReadTrimmedString(root, "executiveSummary", maxLength: 1_200);
            var questions = ParseQuestions(root);

            if (string.IsNullOrWhiteSpace(executiveSummary) || questions.Count == 0)
            {
                return new ParsedSemanticResult(false, SemanticFailureCodes.SchemaInvalid, null);
            }

            return new ParsedSemanticResult(
                true,
                null,
                new SemanticDetail(
                    SubScores: subScores,
                    PossibleMustHaveEquivalences: equivalences,
                    ReadabilityNotes: readabilityNotes,
                    ImprovementSuggestions: [],
                    AchievementRewrites: [],
                    ExecutiveSummary: executiveSummary,
                    InterviewQuestions: questions));
        }
    }

    private static string StripMarkdownCodeFence(string text)
    {
        if (!text.StartsWith("```", StringComparison.Ordinal))
        {
            return text;
        }

        var firstNewLine = text.IndexOf('\n');
        var lastFence = text.LastIndexOf("```", StringComparison.Ordinal);
        if (firstNewLine < 0 || lastFence <= firstNewLine)
        {
            return text;
        }

        return text[(firstNewLine + 1)..lastFence].Trim();
    }

    private static bool TryReadBoundedDecimal(
        JsonElement obj,
        string propertyName,
        decimal min,
        decimal max,
        out decimal value)
    {
        value = 0m;
        if (!obj.TryGetProperty(propertyName, out var prop) || prop.ValueKind != JsonValueKind.Number)
        {
            return false;
        }

        if (!prop.TryGetDecimal(out var raw))
        {
            return false;
        }

        if (raw < min || raw > max)
        {
            return false;
        }

        value = Math.Round(raw, 2, MidpointRounding.AwayFromZero);
        return true;
    }

    private static IReadOnlyList<PossibleMustHaveEquivalence> ParseEquivalences(
        JsonElement root,
        IReadOnlyList<string> missingMustHaveSkills)
    {
        if (missingMustHaveSkills.Count == 0 ||
            !root.TryGetProperty("possibleMustHaveEquivalences", out var arr) ||
            arr.ValueKind != JsonValueKind.Array)
        {
            return [];
        }

        // Solo acepta equivalencias que correspondan a un must-have realmente faltante.
        var allowedMissing = missingMustHaveSkills
            .ToDictionary(SkillMatcher.NormalizeForMatching, s => s, StringComparer.Ordinal);

        var result = new List<PossibleMustHaveEquivalence>();
        var seen = new HashSet<string>(StringComparer.Ordinal);

        foreach (var item in arr.EnumerateArray())
        {
            if (item.ValueKind != JsonValueKind.Object)
            {
                continue;
            }

            var rawMissing = ReadTrimmedString(item, "missingSkill", 100);
            var equivalent = ReadTrimmedString(item, "equivalentInCv", 150);
            var quote = ReadTrimmedString(item, "evidenceQuote", 300);
            var confidence = ReadTrimmedString(item, "confidence", 16)?.ToLowerInvariant();

            if (string.IsNullOrWhiteSpace(rawMissing) ||
                string.IsNullOrWhiteSpace(equivalent) ||
                string.IsNullOrWhiteSpace(quote))
            {
                continue;
            }

            var key = SkillMatcher.NormalizeForMatching(rawMissing);
            if (!allowedMissing.TryGetValue(key, out var canonicalMissing) || !seen.Add(key))
            {
                continue;
            }

            var safeConfidence = confidence is "high" or "medium" or "low" ? confidence : "medium";
            result.Add(new PossibleMustHaveEquivalence(canonicalMissing, equivalent, quote, safeConfidence));

            if (result.Count >= 10)
            {
                break;
            }
        }

        return result;
    }

    private static IReadOnlyList<AchievementRewrite> ParseRewrites(JsonElement root)
    {
        if (!root.TryGetProperty("achievementRewrites", out var arr) || arr.ValueKind != JsonValueKind.Array)
        {
            return [];
        }

        var result = new List<AchievementRewrite>();
        foreach (var item in arr.EnumerateArray())
        {
            if (item.ValueKind != JsonValueKind.Object)
            {
                continue;
            }

            var original = ReadTrimmedString(item, "originalExcerpt", 300);
            var rewrite = ReadTrimmedString(item, "suggestedRewrite", 400);
            var rationale = ReadTrimmedString(item, "rationale", 300);

            if (string.IsNullOrWhiteSpace(original) ||
                string.IsNullOrWhiteSpace(rewrite) ||
                string.IsNullOrWhiteSpace(rationale))
            {
                continue;
            }

            result.Add(new AchievementRewrite(original, rewrite, rationale));
            if (result.Count >= 4)
            {
                break;
            }
        }

        return result;
    }

    private static IReadOnlyList<InterviewQuestionSuggestion> ParseQuestions(JsonElement root)
    {
        if (!root.TryGetProperty("interviewQuestions", out var arr) || arr.ValueKind != JsonValueKind.Array)
        {
            return [];
        }

        var result = new List<InterviewQuestionSuggestion>();
        foreach (var item in arr.EnumerateArray())
        {
            if (item.ValueKind != JsonValueKind.Object)
            {
                continue;
            }

            var question = ReadTrimmedString(item, "question", 400);
            var focus = ReadTrimmedString(item, "gapOrFocus", 250);

            if (string.IsNullOrWhiteSpace(question) || string.IsNullOrWhiteSpace(focus))
            {
                continue;
            }

            result.Add(new InterviewQuestionSuggestion(question, focus));
            if (result.Count >= 5)
            {
                break;
            }
        }

        return result;
    }

    private static IReadOnlyList<string> ReadStringList(
        JsonElement obj,
        string propertyName,
        int maxItems,
        int maxLength)
    {
        if (!obj.TryGetProperty(propertyName, out var arr) || arr.ValueKind != JsonValueKind.Array)
        {
            return [];
        }

        var result = new List<string>();
        foreach (var item in arr.EnumerateArray())
        {
            if (item.ValueKind != JsonValueKind.String)
            {
                continue;
            }

            var text = item.GetString()?.Trim();
            if (string.IsNullOrWhiteSpace(text))
            {
                continue;
            }

            result.Add(Cap(text, maxLength));
            if (result.Count >= maxItems)
            {
                break;
            }
        }

        return result;
    }

    private static string? ReadTrimmedString(JsonElement obj, string propertyName, int maxLength)
    {
        if (!obj.TryGetProperty(propertyName, out var prop) || prop.ValueKind != JsonValueKind.String)
        {
            return null;
        }

        var text = prop.GetString()?.Trim();
        return string.IsNullOrWhiteSpace(text) ? null : Cap(text, maxLength);
    }

    private static string Cap(string text, int maxLength) =>
        text.Length <= maxLength ? text : text[..maxLength];
}