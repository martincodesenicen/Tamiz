using Tamiz.Api.Domain.Entities;
using Tamiz.Api.Domain.Enums;

namespace Tamiz.Api.Features.Analyses;

public sealed record AnalysisComparisonPoint(
    Guid AnalysisRunId,
    Guid CvDocumentId,
    string CvLabel,
    AnalysisStatus Status,
    decimal DeterministicScore,
    decimal? AiScore,
    decimal FinalScore,
    decimal? DeltaDeterministicScore,
    decimal? DeltaAiScore,
    decimal? DeltaFinalScore,
    int MustHavesMet,
    int MustHavesTotal,
    bool AllMustHavesMet,
    IReadOnlyList<string> MatchedMustHaves,
    IReadOnlyList<string> MissingMustHaves,
    IReadOnlyList<string> NewlyMatchedMustHaves,
    IReadOnlyList<string> NewlyMissingMustHaves,
    DateTimeOffset CreatedAt);

public sealed record AnalysisComparisonResponse(
    Guid JobPostingId,
    string JobTitle,
    int TotalRuns,
    Guid BestAnalysisRunId,
    decimal BestFinalScore,
    decimal LatestFinalScore,
    decimal ScoreChangeFromFirst,
    IReadOnlyList<AnalysisComparisonPoint> History);

public static class AnalysisComparisonBuilder
{
    public static AnalysisComparisonResponse Build(
        Guid jobPostingId,
        string jobTitle,
        IReadOnlyList<AnalysisRun> orderedRunsAsc,
        IReadOnlyDictionary<Guid, string> cvLabels)
    {
        if (orderedRunsAsc.Count == 0)
        {
            throw new ArgumentException("Se requiere al menos una corrida para comparar.", nameof(orderedRunsAsc));
        }

        var points = new List<AnalysisComparisonPoint>(orderedRunsAsc.Count);
        AnalysisRun? previousRun = null;
        HashSet<string>? previousMatched = null;

        var bestRun = orderedRunsAsc[0];

        foreach (var run in orderedRunsAsc)
        {
            if (run.FinalScore > bestRun.FinalScore ||
                (run.FinalScore == bestRun.FinalScore && run.CreatedAt >= bestRun.CreatedAt))
            {
                bestRun = run;
            }

            var det = AnalysisRunner.DeserializeDeterministic(run.DeterministicDetail);
            var matched = det.MustHaveMatches.Where(m => m.Matched).Select(m => m.Skill).ToList();
            var missing = det.MustHaveMatches.Where(m => !m.Matched).Select(m => m.Skill).ToList();
            var currentMatchedSet = new HashSet<string>(matched, StringComparer.OrdinalIgnoreCase);

            var newlyMatched = previousMatched is null
                ? []
                : matched.Where(s => !previousMatched.Contains(s)).ToList();

            var newlyMissing = previousMatched is null
                ? []
                : missing.Where(s => previousMatched.Contains(s)).ToList();

            decimal? deltaDet = previousRun is null ? null : run.DeterministicScore - previousRun.DeterministicScore;
            decimal? deltaFinal = previousRun is null ? null : run.FinalScore - previousRun.FinalScore;
            decimal? deltaAi = previousRun is null || !run.AiScore.HasValue || !previousRun.AiScore.HasValue
                ? null
                : run.AiScore.Value - previousRun.AiScore.Value;

            var label = cvLabels.TryGetValue(run.CvDocumentId, out var found) ? found : "CV";

            points.Add(new AnalysisComparisonPoint(
                AnalysisRunId: run.Id,
                CvDocumentId: run.CvDocumentId,
                CvLabel: label,
                Status: run.Status,
                DeterministicScore: run.DeterministicScore,
                AiScore: run.AiScore,
                FinalScore: run.FinalScore,
                DeltaDeterministicScore: deltaDet,
                DeltaAiScore: deltaAi,
                DeltaFinalScore: deltaFinal,
                MustHavesMet: run.MustHavesMet,
                MustHavesTotal: run.MustHavesTotal,
                AllMustHavesMet: run.AllMustHavesMet,
                MatchedMustHaves: matched,
                MissingMustHaves: missing,
                NewlyMatchedMustHaves: newlyMatched,
                NewlyMissingMustHaves: newlyMissing,
                CreatedAt: run.CreatedAt));

            previousRun = run;
            previousMatched = currentMatchedSet;
        }

        var first = orderedRunsAsc[0];
        var latest = orderedRunsAsc[^1];

        return new AnalysisComparisonResponse(
            JobPostingId: jobPostingId,
            JobTitle: jobTitle,
            TotalRuns: points.Count,
            BestAnalysisRunId: bestRun.Id,
            BestFinalScore: bestRun.FinalScore,
            LatestFinalScore: latest.FinalScore,
            ScoreChangeFromFirst: latest.FinalScore - first.FinalScore,
            History: points);
    }
}