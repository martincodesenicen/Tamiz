using System.Text.RegularExpressions;

namespace Tamiz.Api.Common.Text;

public static partial class PiiRedactor
{
    [GeneratedRegex(@"[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}")]
    private static partial Regex EmailRegex();

    [GeneratedRegex(@"https?://\S+", RegexOptions.IgnoreCase)]
    private static partial Regex UrlRegex();

    [GeneratedRegex(@"(?<!\w)(?:\+?\d[\d\s().\-]{6,}\d)(?!\w)")]
    private static partial Regex PhoneRegex();

    public static string Redact(string? input)
    {
        if (string.IsNullOrWhiteSpace(input))
        {
            return string.Empty;
        }

        var result = EmailRegex().Replace(input, "[EMAIL]");
        result = UrlRegex().Replace(result, "[URL]");
        result = PhoneRegex().Replace(result, "[PHONE]");
        return result;
    }
}