using Tamiz.Api.Common.Text;

namespace Tamiz.Tests.Parsing;

public sealed class TextNormalizerAndRedactorTests
{
    [Fact]
    public void Normalize_RemovesZeroWidthAndControlCharacters_AndFlagsIt()
    {
        var raw = "Desarrollador\u200B   Backend\r\n\r\n\r\n.NET\u00AD 10";
        var result = TextNormalizer.Normalize(raw);

        Assert.True(result.RemovedInvisibleChars);
        Assert.Equal("Desarrollador Backend\n\n.NET 10", result.Text);
    }

    [Fact]
    public void NormalizeForHash_ProducesSameSha256ForWhitespaceAndCaseDifferences()
    {
        var hashA = ContentHasher.Sha256Hex(TextNormalizer.NormalizeForHash("C#   ASP.NET\nCore"));
        var hashB = ContentHasher.Sha256Hex(TextNormalizer.NormalizeForHash("c# asp.net core"));

        Assert.Equal(64, hashA.Length);
        Assert.Equal(hashA, hashB);
    }

    [Fact]
    public void SanitizeFileName_StripsWindowsAndUnixDirectoryTraversal()
    {
        Assert.Equal("cv.pdf", TextNormalizer.SanitizeFileName(@"C:\Users\Juan\cv.pdf", "fallback.bin"));
        Assert.Equal("passwd.pdf", TextNormalizer.SanitizeFileName("../../etc/passwd.pdf", "fallback.bin"));
    }

    [Fact]
    public void PiiRedactor_MasksEmailsPhonesAndUrls()
    {
        var text = "Contacto: juan.perez@mail.com | +54 9 376 4123456 | https://linkedin.com/in/juan";
        var redacted = PiiRedactor.Redact(text);

        Assert.DoesNotContain("juan.perez@mail.com", redacted);
        Assert.DoesNotContain("4123456", redacted);
        Assert.DoesNotContain("linkedin.com", redacted);
        Assert.Contains("[EMAIL]", redacted);
        Assert.Contains("[PHONE]", redacted);
        Assert.Contains("[URL]", redacted);
    }
}