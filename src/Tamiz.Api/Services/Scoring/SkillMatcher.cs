using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;
using Tamiz.Api.Common.Text;

namespace Tamiz.Api.Services.Scoring;

public static partial class SkillMatcher
{
    private static readonly TimeSpan RegexTimeout = TimeSpan.FromMilliseconds(200);

    private static readonly Dictionary<string, string> ToCanonical;
    private static readonly Dictionary<string, string[]> CanonicalToGroup;
    private static readonly Dictionary<string, string[]> ReverseImpliedLookup;
    private static readonly (string NormalizedTerm, string CanonicalKey, Regex Pattern)[] CompiledTechTerms;

    [GeneratedRegex(@"\s+")]
    private static partial Regex MultiSpaceRegex();

    [GeneratedRegex(@"\s*/\s*")]
    private static partial Regex SlashSpaceRegex();

    [GeneratedRegex(@"[\p{L}\p{N}]{4,}")]
    private static partial Regex GeneralWordRegex();

    static SkillMatcher()
    {
        ToCanonical = new Dictionary<string, string>(StringComparer.Ordinal);
        CanonicalToGroup = new Dictionary<string, string[]>(StringComparer.Ordinal);

        foreach (var group in SkillCatalog.SymmetricAliasGroups)
        {
            var normalizedGroup = group
                .Select(NormalizeForMatching)
                .Distinct(StringComparer.Ordinal)
                .ToArray();

            var canonical = normalizedGroup[0];
            CanonicalToGroup[canonical] = normalizedGroup;

            foreach (var alias in normalizedGroup)
            {
                ToCanonical[alias] = canonical;
            }
        }

        var reverseMap = new Dictionary<string, HashSet<string>>(StringComparer.Ordinal);
        foreach (var (sourceRaw, targetsRaw) in SkillCatalog.ImpliedSkills)
        {
            var sourceCanonical = GetCanonicalKey(NormalizeForMatching(sourceRaw));
            var sourceTerms = GetSymmetricTerms(sourceCanonical);

            foreach (var targetRaw in targetsRaw)
            {
                var targetCanonical = GetCanonicalKey(NormalizeForMatching(targetRaw));
                if (!reverseMap.TryGetValue(targetCanonical, out var implyingSet))
                {
                    implyingSet = new HashSet<string>(StringComparer.Ordinal);
                    reverseMap[targetCanonical] = implyingSet;
                }

                foreach (var term in sourceTerms)
                {
                    implyingSet.Add(term);
                }
            }
        }

        ReverseImpliedLookup = reverseMap.ToDictionary(
            kvp => kvp.Key,
            kvp => kvp.Value.OrderByDescending(t => t.Length).ToArray(),
            StringComparer.Ordinal);

        // Orden descendente por longitud para evitar doble conteo (ej. "asp.net core" antes de "asp.net").
        CompiledTechTerms = SkillCatalog.ExtractableTechTerms
            .Select(NormalizeForMatching)
            .Distinct(StringComparer.Ordinal)
            .OrderByDescending(t => t.Length)
            .Select(term => (
                NormalizedTerm: term,
                CanonicalKey: GetCanonicalKey(term),
                Pattern: BuildTermRegex(term, compiled: true)))
            .ToArray();
    }

    public static string NormalizeForMatching(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw))
        {
            return string.Empty;
        }

        var cleaned = TextNormalizer.Normalize(raw).Text
            .Replace('\u2013', '-')
            .Replace('\u2014', '-')
            .ToLowerInvariant();

        cleaned = RemoveDiacritics(cleaned);
        cleaned = SlashSpaceRegex().Replace(cleaned, "/");
        cleaned = MultiSpaceRegex().Replace(cleaned, " ").Trim();
        return cleaned;
    }

    public static string GetCanonicalKey(string normalizedTerm) =>
        ToCanonical.TryGetValue(normalizedTerm, out var canonical) ? canonical : normalizedTerm;

    public static SkillMatchItem MatchSkill(string normalizedSafeCvText, string displaySkill)
    {
        var normalizedSkill = NormalizeForMatching(displaySkill);
        if (normalizedSkill.Length == 0 || normalizedSafeCvText.Length == 0)
        {
            return new SkillMatchItem(displaySkill, false, null, false);
        }

        // 1. Coincidencia exacta normalizada (respetando límites de palabra/símbolos).
        if (IsTermPresent(normalizedSafeCvText, normalizedSkill))
        {
            return new SkillMatchItem(displaySkill, true, normalizedSkill, false);
        }

        var canonical = GetCanonicalKey(normalizedSkill);

        // 2. Alias simétricos.
        foreach (var alias in GetSymmetricTerms(canonical))
        {
            if (alias == normalizedSkill)
            {
                continue;
            }

            if (IsTermPresent(normalizedSafeCvText, alias))
            {
                return new SkillMatchItem(displaySkill, true, alias, true);
            }
        }

        // 3. Implicaciones direccionales (ej. "asp.net core" implica ".net").
        if (ReverseImpliedLookup.TryGetValue(canonical, out var implyingTerms))
        {
            foreach (var implying in implyingTerms)
            {
                if (IsTermPresent(normalizedSafeCvText, implying))
                {
                    return new SkillMatchItem(displaySkill, true, implying, true);
                }
            }
        }

        return new SkillMatchItem(displaySkill, false, null, false);
    }

    public static bool IsTermPresent(string normalizedText, string normalizedTerm)
    {
        if (normalizedTerm.Length == 0 || normalizedText.Length == 0)
        {
            return false;
        }

        var regex = BuildTermRegex(normalizedTerm, compiled: false);
        return regex.IsMatch(normalizedText);
    }

    public static (IReadOnlyList<string> Keywords, string Mode) ExtractDescriptionKeywords(
        string normalizedDescription,
        IEnumerable<string> explicitMustHaveSkills,
        IEnumerable<string> explicitNiceToHaveSkills,
        int maxTechKeywords,
        int maxFallbackKeywords)
    {
        var explicitCanonicals = explicitMustHaveSkills
            .Concat(explicitNiceToHaveSkills)
            .Select(NormalizeForMatching)
            .Where(s => s.Length > 0)
            .Select(GetCanonicalKey)
            .ToHashSet(StringComparer.Ordinal);

        var workingText = normalizedDescription;
        var foundTechCanonical = new HashSet<string>(StringComparer.Ordinal);
        var selectedKeywords = new List<string>();
        var sawAnyTechTermInDescription = false;

        foreach (var (term, canonical, pattern) in CompiledTechTerms)
        {
            if (!pattern.IsMatch(workingText))
            {
                continue;
            }

            sawAnyTechTermInDescription = true;
            // Enmascara el tramo encontrado para no re-matchear sub-términos (ej. "sql" dentro de "sql server").
            workingText = pattern.Replace(workingText, m => new string(' ', m.Length));

            if (explicitCanonicals.Contains(canonical))
            {
                continue;
            }

            if (foundTechCanonical.Add(canonical))
            {
                selectedKeywords.Add(canonical);
            }
        }

        if (selectedKeywords.Count > 0)
        {
            var capped = selectedKeywords
                .Order(StringComparer.Ordinal)
                .Take(maxTechKeywords)
                .ToList();

            return (capped, "TechTerms");
        }

        // Si es una oferta técnica cuyas skills ya estaban todas en Must/Nice, no rellenar con palabras genéricas.
        var hasExplicitTechSkill = explicitCanonicals.Any(key =>
            CompiledTechTerms.Any(t => t.CanonicalKey == key));

        if (sawAnyTechTermInDescription || hasExplicitTechSkill)
        {
            return ([], "None");
        }

        // Fallback para ofertas no técnicas (ej. administración, ventas).
        var generalKeywords = new List<string>();
        var seenGeneral = new HashSet<string>(StringComparer.Ordinal);

        foreach (Match match in GeneralWordRegex().Matches(normalizedDescription))
        {
            var token = match.Value;
            if (token.All(char.IsDigit) ||
                SkillCatalog.StopWords.Contains(token) ||
                explicitCanonicals.Contains(token))
            {
                continue;
            }

            if (seenGeneral.Add(token))
            {
                generalKeywords.Add(token);
                if (generalKeywords.Count >= maxFallbackKeywords)
                {
                    break;
                }
            }
        }

        return generalKeywords.Count > 0
            ? (generalKeywords.Order(StringComparer.Ordinal).ToList(), "GeneralTerms")
            : ([], "None");
    }

    private static IReadOnlyList<string> GetSymmetricTerms(string canonical) =>
        CanonicalToGroup.TryGetValue(canonical, out var group) ? group : [canonical];

    private static Regex BuildTermRegex(string normalizedTerm, bool compiled)
    {
        // Bloquea letras, dígitos, _, + y # pegados para distinguir "C" vs "C#"/"CSS" y "Java" vs "JavaScript".
        var pattern = $@"(?<![\p{{L}}\p{{N}}_+#]){Regex.Escape(normalizedTerm)}(?![\p{{L}}\p{{N}}_+#])";
        var options = RegexOptions.CultureInvariant | (compiled ? RegexOptions.Compiled : RegexOptions.None);
        return new Regex(pattern, options, RegexTimeout);
    }

    private static string RemoveDiacritics(string text)
    {
        var formD = text.Normalize(NormalizationForm.FormD);
        var sb = new StringBuilder(formD.Length);

        foreach (var ch in formD)
        {
            if (CharUnicodeInfo.GetUnicodeCategory(ch) != UnicodeCategory.NonSpacingMark)
            {
                sb.Append(ch);
            }
        }

        return sb.ToString().Normalize(NormalizationForm.FormC);
    }
}