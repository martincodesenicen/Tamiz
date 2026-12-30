using System.Security.Cryptography;
using System.Text;

namespace Tamiz.Api.Common.Text;

public static class ContentHasher
{
    public static string Sha256Hex(string input)
    {
        var bytes = Encoding.UTF8.GetBytes(input);
        var hash = SHA256.HashData(bytes);
        return Convert.ToHexStringLower(hash);
    }
}