using System.Text.Json;
using Tamiz.Api.Domain.Entities;
using Tamiz.Api.Domain.Enums;
using Tamiz.Api.Features.Analyses;
using Tamiz.Api.Services.Scoring;

namespace Tamiz.Tests.Pipeline;

public sealed class AnalysisComparisonBuilderTests
{
    [Fact]
    public void Build_ComputesDeltasAndMustHaveDiffsAcrossCvVersions()
    {
        var jobId = Guid.NewGuid();
        var cv1 = Guid.NewGuid();
        var cv2 = Guid.NewGuid();
        var baseTime = DateTimeOffset.UtcNow.AddDays(-2);

        var run1 = BuildRun(jobId, cv1, det: 50m, ai: 60m, final: 45m,
            musts: [("C#", true), ("PostgreSQL", false), ("Docker", false)],
            createdAt: baseTime);

        var run2 = BuildRun(jobId, cv2, det: 85m, ai: 80m, final: 60m,
            musts: [("C#", true), ("PostgreSQL", true), ("Docker", false)],
            createdAt: baseTime.AddDays(1));

        var labels = new Dictionary<Guid, string>
        {
            [cv1] = "CV Backend v1",
            [cv2] = "CV Backend v2"
        };

        var comparison = AnalysisComparisonBuilder.Build(jobId, "Backend .NET", [run1, run2], labels);

        Assert.Equal(2, comparison.TotalRuns);
        Assert.Equal(run2.Id, comparison.BestAnalysisRunId);
        Assert.Equal(60m, comparison.BestFinalScore);
        Assert.Equal(15m, comparison.ScoreChangeFromFirst);

        Assert.Null(comparison.History[0].DeltaFinalScore);
        Assert.Equal(35m, comparison.History[1].DeltaDeterministicScore);
        Assert.Equal(20m, comparison.History[1].DeltaAiScore);
        Assert.Equal(15m, comparison.History[1].DeltaFinalScore);
        Assert.Equal(["PostgreSQL"], comparison.History[1].NewlyMatchedMustHaves);
        Assert.Empty(comparison.History[1].NewlyMissingMustHaves);
    }

    private static AnalysisRun BuildRun(
        Guid jobId,
        Guid cvId,
        decimal det,
        decimal? ai,
        decimal final,
        (string Skill, bool Matched)[] musts,
        DateTimeOffset createdAt)
    {
        var detResult = new DeterministicScoreResult(
            ScoringVersion: "det-v1.0",
            DeterministicScore: det,
            FallbackFinalScore: final,
            MustHaveCapApplied: true,
            MustHaveCapLimit: 60m,
            MustHaveScore: null,
            NiceToHaveScore: null,
            KeywordScore: null,
            MustHavesTotal: musts.Length,
            MustHavesMet: musts.Count(m => m.Matched),
            AllMustHavesMet: musts.All(m => m.Matched),
            NiceToHaveTotal: 0,
            NiceToHaveMet: 0,
            KeywordsTotal: 0,
            KeywordsMet: 0,
            AppliedWeights: new AppliedWeights(1m, 0m, 0m),
            KeywordExtractionMode: "None",
            MustHaveMatches: musts.Select(m => new SkillMatchItem(m.Skill, m.Matched, m.Matched ? m.Skill : null, false)).ToList(),
            NiceToHaveMatches: [],
            KeywordMatches: []);

        return new AnalysisRun
        {
            Id = Guid.NewGuid(),
            InitiatedByUserId = Guid.NewGuid(),
            Audience = AnalysisAudience.Candidate,
            CvDocumentId = cvId,
            JobPostingId = jobId,
            CacheKey = new string('a', 64),
            Status = ai.HasValue ? AnalysisStatus.Completed : AnalysisStatus.PendingSemantic,
            DeterministicScore = det,
            AiScore = ai,
            RawCombinedScore = det,
            FinalScore = final,
            MustHavesTotal = detResult.MustHavesTotal,
            MustHavesMet = detResult.MustHavesMet,
            AllMustHavesMet = detResult.AllMustHavesMet,
            ScoringVersion = "det-v1.0",
            PromptVersion = "sem-v1.0",
            DeterministicDetail = JsonSerializer.Serialize(detResult, AnalysisRunner.JsonOptions),
            CreatedAt = createdAt
        };
    }
}