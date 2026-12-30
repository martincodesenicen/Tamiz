using Tamiz.Api.Domain.Enums;
using Tamiz.Api.Services.Ai;

namespace Tamiz.Tests.Analysis;

public sealed class AnalysisCacheKeyTests
{
    [Fact]
    public void Compute_IsDeterministicAndDiffersByAudienceAndVersions()
    {
        var baseCandidate = AnalysisCacheKey.Compute("cv1", "job1", "det-v1.0", "sem-v1.0", AnalysisAudience.Candidate);
        var sameCandidate = AnalysisCacheKey.Compute("cv1", "job1", "det-v1.0", "sem-v1.0", AnalysisAudience.Candidate);
        var recruiter = AnalysisCacheKey.Compute("cv1", "job1", "det-v1.0", "sem-v1.0", AnalysisAudience.Recruiter);
        var newPrompt = AnalysisCacheKey.Compute("cv1", "job1", "det-v1.0", "sem-v1.1", AnalysisAudience.Candidate);
        var newScoring = AnalysisCacheKey.Compute("cv1", "job1", "det-v1.1", "sem-v1.0", AnalysisAudience.Candidate);

        Assert.Equal(64, baseCandidate.Length);
        Assert.Equal(baseCandidate, sameCandidate);
        Assert.NotEqual(baseCandidate, recruiter);
        Assert.NotEqual(baseCandidate, newPrompt);
        Assert.NotEqual(baseCandidate, newScoring);
    }
}