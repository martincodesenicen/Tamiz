using System.Text;
using System.Text.RegularExpressions;

namespace Tamiz.Api.Common.Text;

public sealed record NormalizedTextResult(string Text, bool RemovedInvisibleChars);

public static partial class TextNormalizer
{
    [GeneratedRegex("[ \t]+")]
    private static partial Regex HorizontalWhitespaceRegex();

    [GeneratedRegex(@"\n{3,}")]
    private static partial Regex ExcessiveNewlinesRegex();

    [GeneratedRegex(@"\s+")]
    private static partial Regex AnyWhitespaceRegex();

    [GeneratedRegex(@"[\p{L}\p{N}]")]
    private static partial Regex AlphanumericRegex();

    public static NormalizedTextResult Normalize(string rawText)
    {
        if (string.IsNullOrEmpty(rawText))
        {
            return new NormalizedTextResult(string.Empty, false);
        }

        var normalized = rawText.Normalize(NormalizationForm.FormC)
            .Replace("\r\n", "\n")
            .Replace('\r', '\n');

        var sb = new StringBuilder(normalized.Length);
        var removedInvisible = false;

        foreach (var ch in normalized)
        {
            if (IsInvisibleOrUnsafeControl(ch))
            {
                removedInvisible = true;
                continue;
            }

            sb.Append(ch);
        }

        var lines = sb.ToString()
            .Split('\n')
            .Select(line => HorizontalWhitespaceRegex().Replace(line, " ").Trim());

        var cleaned = ExcessiveNewlinesRegex()
            .Replace(string.Join('\n', lines), "\n\n")
            .Trim();

        return new NormalizedTextResult(cleaned, removedInvisible);
    }

    public static string NormalizeForHash(string normalizedText)
    {
        if (string.IsNullOrWhiteSpace(normalizedText))
        {
            return string.Empty;
        }

        return AnyWhitespaceRegex()
            .Replace(normalizedText.Trim().ToLowerInvariant(), " ");
    }

    public static int CountAlphanumericChars(string text) =>
        AlphanumericRegex().Count(text);

    public static string SanitizeFileName(string? rawFileName, string fallback)
    {
        if (string.IsNullOrWhiteSpace(rawFileName))
        {
            return fallback;
        }

        // Normaliza separadores de Windows incluso cuando corre en contenedor Linux.
        var leaf = Path.GetFileName(rawFileName.Replace('\\', '/')).Trim();
        var cleaned = new string(leaf.Where(c => !char.IsControl(c)).ToArray());

        if (string.IsNullOrWhiteSpace(cleaned))
        {
            return fallback;
        }

        return cleaned.Length > 255 ? cleaned[^255..] : cleaned;
    }

    private static bool IsInvisibleOrUnsafeControl(char ch)
    {
        if (ch is '\n' or '\t')
        {
            return false;
        }

        if (ch is '\u200B' or '\u200C' or '\u200D' or '\u2060' or '\uFEFF' or '\u00AD')
        {
            return true;
        }

        return char.IsControl(ch);
    }
}