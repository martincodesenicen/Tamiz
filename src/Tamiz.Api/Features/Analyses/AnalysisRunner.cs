using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.EntityFrameworkCore;
using Tamiz.Api.Domain.Entities;
using Tamiz.Api.Domain.Enums;
using Tamiz.Api.Persistence;
using Tamiz.Api.Services.Ai;
using Tamiz.Api.Services.Parsing;
using Tamiz.Api.Services.Scoring;

namespace Tamiz.Api.Features.Analyses;

public sealed record AnalysisExecutionInputs(
    Guid CvId,
    string CvLabel,
    string CvContentHash,
    string CvExtractedText,
    string CvFormatWarningsJson,
    Guid JobId,
    string JobTitle,
    string JobContentHash,
    string JobRawDescription,
    IReadOnlyList<string> MustHaveSkills,
    IReadOnlyList<string> NiceToHaveSkills);

public sealed record AnalysisExecutionResult(AnalysisRun Run, bool CacheHit);

public static class AnalysisRunner
{
    public static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter() }
    };

    public static async Task<AnalysisExecutionResult> ExecuteOrGetCachedAsync(
        Guid initiatedByUserId,
        AnalysisAudience audience,
        AnalysisExecutionInputs inputs,
        bool forceReanalyze,
        bool executeAi,
        string skipAiReason,
        TamizDbContext db,
        IDeterministicScorer scorer,
        ISemanticEvaluator semanticEvaluator,
        CancellationToken ct)
    {
        var cacheKey = AnalysisCacheKey.Compute(
            inputs.CvContentHash,
            inputs.JobContentHash,
            scorer.ScoringVersion,
            semanticEvaluator.PromptVersion,
            audience);

        if (!forceReanalyze)
        {
            var cached = await db.AnalysisRuns
                .AsNoTracking()
                .Where(a => a.InitiatedByUserId == initiatedByUserId &&
                            a.CacheKey == cacheKey &&
                            a.Status == AnalysisStatus.Completed)
                .OrderByDescending(a => a.CreatedAt)
                .FirstOrDefaultAsync(ct);

            if (cached is not null)
            {
                return new AnalysisExecutionResult(cached, CacheHit: true);
            }
        }

        var detResult = scorer.Score(
            inputs.CvExtractedText,
            inputs.JobRawDescription,
            inputs.MustHaveSkills,
            inputs.NiceToHaveSkills);

        SemanticEvaluationOutcome semanticOutcome;
        if (executeAi)
        {
            semanticOutcome = await semanticEvaluator.EvaluateAsync(
                new SemanticEvaluationRequest(
                    Audience: audience,
                    CvExtractedText: inputs.CvExtractedText,
                    CvFormatWarnings: DeserializeWarnings(inputs.CvFormatWarningsJson),
                    JobTitle: inputs.JobTitle,
                    JobRawDescription: inputs.JobRawDescription,
                    MustHaveSkills: inputs.MustHaveSkills,
                    NiceToHaveSkills: inputs.NiceToHaveSkills,
                    DeterministicResult: detResult),
                ct);
        }
        else
        {
            semanticOutcome = SemanticEvaluationOutcome.Failed(
                AnalysisStatus.PendingSemantic,
                skipAiReason,
                semanticEvaluator.PromptVersion,
                modelName: null,
                inputTokens: null,
                outputTokens: null,
                durationMs: 0);
        }

        var combined = scorer.CombineWithAi(
            detResult.DeterministicScore,
            semanticOutcome.AiScore,
            detResult.MustHavesTotal,
            detResult.MustHavesMet);

        var run = new AnalysisRun
        {
            Id = Guid.NewGuid(),
            InitiatedByUserId = initiatedByUserId,
            Audience = audience,
            CvDocumentId = inputs.CvId,
            JobPostingId = inputs.JobId,
            CacheKey = cacheKey,
            Status = semanticOutcome.TargetStatus,
            FailureReason = semanticOutcome.FailureReason,
            DeterministicScore = detResult.DeterministicScore,
            AiScore = semanticOutcome.AiScore,
            RawCombinedScore = combined.RawCombinedScore,
            FinalScore = combined.FinalScore,
            MustHavesTotal = detResult.MustHavesTotal,
            MustHavesMet = detResult.MustHavesMet,
            AllMustHavesMet = detResult.AllMustHavesMet,
            ScoringVersion = detResult.ScoringVersion,
            PromptVersion = semanticOutcome.PromptVersion,
            ModelName = semanticOutcome.ModelName,
            InputTokens = semanticOutcome.InputTokens,
            OutputTokens = semanticOutcome.OutputTokens,
            DurationMs = semanticOutcome.DurationMs,
            DeterministicDetail = JsonSerializer.Serialize(detResult, JsonOptions),
            SemanticDetail = semanticOutcome.Detail is null
                ? null
                : JsonSerializer.Serialize(semanticOutcome.Detail, JsonOptions),
            CreatedAt = DateTimeOffset.UtcNow
        };

        db.AnalysisRuns.Add(run);
        await db.SaveChangesAsync(ct);

        return new AnalysisExecutionResult(run, CacheHit: false);
    }

    public static AnalysisDetailResponse ToDetailResponse(
        AnalysisRun run,
        string cvLabel,
        string jobTitle,
        bool cacheHit,
        IDeterministicScorer scorer)
    {
        var detDetail = DeserializeDeterministic(run.DeterministicDetail);
        var semDetail = DeserializeSemantic(run.SemanticDetail);

        var combined = scorer.CombineWithAi(
            run.DeterministicScore,
            run.AiScore,
            run.MustHavesTotal,
            run.MustHavesMet);

        return new AnalysisDetailResponse(
            Id: run.Id,
            CacheHit: cacheHit,
            Audience: run.Audience,
            Status: run.Status,
            FailureReason: run.FailureReason,
            CvDocumentId: run.CvDocumentId,
            CvLabel: cvLabel,
            JobPostingId: run.JobPostingId,
            JobTitle: jobTitle,
            CacheKey: run.CacheKey,
            DeterministicScore: run.DeterministicScore,
            AiScore: run.AiScore,
            RawCombinedScore: run.RawCombinedScore,
            FinalScore: run.FinalScore,
            MustHaveCapApplied: combined.MustHaveCapApplied,
            MustHaveCapLimit: combined.CapLimit,
            MustHaveCapReason: combined.CapReason,
            MustHavesMet: run.MustHavesMet,
            MustHavesTotal: run.MustHavesTotal,
            AllMustHavesMet: run.AllMustHavesMet,
            ScoringVersion: run.ScoringVersion,
            PromptVersion: run.PromptVersion,
            ModelName: run.ModelName,
            InputTokens: run.InputTokens,
            OutputTokens: run.OutputTokens,
            DurationMs: run.DurationMs,
            DeterministicDetail: detDetail,
            SemanticDetail: semDetail,
            CreatedAt: run.CreatedAt);
    }

    public static DeterministicScoreResult DeserializeDeterministic(string json) =>
        JsonSerializer.Deserialize<DeterministicScoreResult>(json, JsonOptions)!;

    public static SemanticDetail? DeserializeSemantic(string? json) =>
        string.IsNullOrWhiteSpace(json)
            ? null
            : JsonSerializer.Deserialize<SemanticDetail>(json, JsonOptions);

    public static IReadOnlyList<FormatWarning> DeserializeWarnings(string json) =>
        string.IsNullOrWhiteSpace(json)
            ? []
            : JsonSerializer.Deserialize<List<FormatWarning>>(json, JsonOptions) ?? [];
}