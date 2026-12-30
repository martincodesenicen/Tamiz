using System.Text.Json;
using System.Text.RegularExpressions;
using Tamiz.Api.Common.Text;
using Tamiz.Api.Domain.Enums;

namespace Tamiz.Api.Features.Jobs;

public static partial class JobContentHelper
{
    public const int MaxSkillsPerList = 30;
    public const int MaxSkillLength = 60;
    public const int MinDescriptionLength = 30;
    public const int MaxDescriptionLength = 25_000;
    public const int MinSlugLength = 3;
    public const int MaxSlugLength = 120;

    [GeneratedRegex(@"\s+")]
    private static partial Regex AnyWhitespaceRegex();

    [GeneratedRegex(@"^[a-z0-9]+(?:-[a-z0-9]+)*$")]
    private static partial Regex SlugRegex();

    public static string NormalizeDescription(string rawDescription) =>
        TextNormalizer.Normalize(rawDescription).Text;

    public static string NormalizeSkillForDisplay(string rawSkill)
    {
        var normalized = TextNormalizer.Normalize(rawSkill).Text;
        return AnyWhitespaceRegex().Replace(normalized, " ").Trim();
    }

    public static List<string> NormalizeSkillList(IEnumerable<string>? rawSkills)
    {
        if (rawSkills is null)
        {
            return [];
        }

        var result = new List<string>();
        var seen = new HashSet<string>(StringComparer.Ordinal);

        foreach (var raw in rawSkills)
        {
            if (string.IsNullOrWhiteSpace(raw))
            {
                continue;
            }

            var display = NormalizeSkillForDisplay(raw);
            if (display.Length == 0)
            {
                continue;
            }

            var key = TextNormalizer.NormalizeForHash(display);
            if (seen.Add(key))
            {
                result.Add(display);
            }
        }

        return result;
    }

    public static bool HasOverlappingSkills(
        IEnumerable<string>? mustHaveSkills,
        IEnumerable<string>? niceToHaveSkills)
    {
        if (mustHaveSkills is null || niceToHaveSkills is null)
        {
            return false;
        }

        var mustKeys = mustHaveSkills
            .Select(NormalizeSkillForDisplay)
            .Where(s => s.Length > 0)
            .Select(TextNormalizer.NormalizeForHash)
            .ToHashSet(StringComparer.Ordinal);

        return niceToHaveSkills
            .Select(NormalizeSkillForDisplay)
            .Where(s => s.Length > 0)
            .Select(TextNormalizer.NormalizeForHash)
            .Any(mustKeys.Contains);
    }

    public static string ComputeContentHash(
        string normalizedDescription,
        IEnumerable<string> normalizedMustHaveSkills,
        IEnumerable<string> normalizedNiceToHaveSkills)
    {
        // JSON canónico evita colisiones por separadores si una skill cambia de lista.
        var payload = JsonSerializer.Serialize(new
        {
            description = TextNormalizer.NormalizeForHash(normalizedDescription),
            mustHave = normalizedMustHaveSkills
                .Select(TextNormalizer.NormalizeForHash)
                .Distinct(StringComparer.Ordinal)
                .Order(StringComparer.Ordinal)
                .ToArray(),
            niceToHave = normalizedNiceToHaveSkills
                .Select(TextNormalizer.NormalizeForHash)
                .Distinct(StringComparer.Ordinal)
                .Order(StringComparer.Ordinal)
                .ToArray()
        });

        return ContentHasher.Sha256Hex(payload);
    }

    public static string? NormalizeSlug(string? rawSlug)
    {
        if (string.IsNullOrWhiteSpace(rawSlug))
        {
            return null;
        }

        return rawSlug.Trim().ToLowerInvariant();
    }

    public static bool IsValidSlug(string? normalizedSlug) =>
        normalizedSlug is not null &&
        normalizedSlug.Length is >= MinSlugLength and <= MaxSlugLength &&
        SlugRegex().IsMatch(normalizedSlug);

    public static bool CanTransitionStatus(JobPostingStatus current, JobPostingStatus target) =>
        (current, target) switch
        {
            (JobPostingStatus.Draft, JobPostingStatus.Open) => true,
            (JobPostingStatus.Draft, JobPostingStatus.Closed) => true,
            (JobPostingStatus.Open, JobPostingStatus.Closed) => true,
            (JobPostingStatus.Closed, JobPostingStatus.Open) => true,
            _ => false
        };

    public static bool TryParseStatus(string? rawStatus, out JobPostingStatus status)
    {
        switch (rawStatus?.Trim().ToLowerInvariant())
        {
            case "draft":
                status = JobPostingStatus.Draft;
                return true;
            case "open":
                status = JobPostingStatus.Open;
                return true;
            case "closed":
                status = JobPostingStatus.Closed;
                return true;
            default:
                status = default;
                return false;
        }
    }
}