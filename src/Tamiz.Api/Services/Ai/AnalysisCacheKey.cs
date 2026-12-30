using System.Text.Json;
using Tamiz.Api.Common.Text;
using Tamiz.Api.Domain.Enums;

namespace Tamiz.Api.Services.Ai;

public static class AnalysisCacheKey
{
    public static string Compute(
        string cvContentHash,
        string jobContentHash,
        string scoringVersion,
        string promptVersion,
        AnalysisAudience audience)
    {
        var payload = JsonSerializer.Serialize(new
        {
            cvHash = cvContentHash,
            jobHash = jobContentHash,
            scoringVersion,
            promptVersion,
            audience = audience.ToString()
        });

        return ContentHasher.Sha256Hex(payload);
    }
}