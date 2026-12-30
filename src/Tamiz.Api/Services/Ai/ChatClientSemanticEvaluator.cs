using System.Diagnostics;
using Microsoft.Extensions.AI;
using Microsoft.Extensions.Options;
using Tamiz.Api.Domain.Enums;

namespace Tamiz.Api.Services.Ai;

public interface ISemanticEvaluator
{
    string PromptVersion { get; }
    Task<SemanticEvaluationOutcome> EvaluateAsync(SemanticEvaluationRequest request, CancellationToken ct);
}

public sealed class ChatClientSemanticEvaluator(
    IChatClient chatClient,
    IOptions<AiOptions> options,
    ILogger<ChatClientSemanticEvaluator> logger) : ISemanticEvaluator
{
    private readonly AiOptions _options = options.Value;

    public string PromptVersion => _options.PromptVersion;

    public async Task<SemanticEvaluationOutcome> EvaluateAsync(
        SemanticEvaluationRequest request,
        CancellationToken ct)
    {
        if (!_options.Enabled)
        {
            return SemanticEvaluationOutcome.Failed(
                AnalysisStatus.PendingSemantic,
                SemanticFailureCodes.Disabled,
                _options.PromptVersion,
                modelName: null,
                inputTokens: null,
                outputTokens: null,
                durationMs: 0);
        }

        var prompt = SemanticPromptBuilder.Build(request, _options);
        var messages = new List<ChatMessage>
        {
            new(ChatRole.System, prompt.SystemPrompt),
            new(ChatRole.User, prompt.UserPrompt)
        };

        var chatOptions = new ChatOptions
        {
            ModelId = string.IsNullOrWhiteSpace(_options.Model) ? null : _options.Model,
            Temperature = _options.Temperature,
            MaxOutputTokens = _options.MaxOutputTokens,
            ResponseFormat = ChatResponseFormat.Json
        };

        using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(ct);
        timeoutCts.CancelAfter(TimeSpan.FromSeconds(_options.TimeoutSeconds));

        var sw = Stopwatch.StartNew();
        ChatResponse response;

        try
        {
            response = await chatClient.GetResponseAsync(messages, chatOptions, timeoutCts.Token);
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested)
        {
            sw.Stop();
            logger.LogWarning(
                "Evaluación semántica excedió timeout de {TimeoutSeconds}s (audience={Audience}, promptVersion={PromptVersion})",
                _options.TimeoutSeconds, request.Audience, _options.PromptVersion);

            return SemanticEvaluationOutcome.Failed(
                AnalysisStatus.PendingSemantic,
                SemanticFailureCodes.Timeout,
                _options.PromptVersion,
                _options.Model,
                inputTokens: null,
                outputTokens: null,
                durationMs: ElapsedMs(sw));
        }
        catch (AiProviderException ex)
        {
            sw.Stop();
            logger.LogWarning(
                "Fallo del proveedor de IA: code={ErrorCode}, audience={Audience}, durationMs={DurationMs}",
                ex.ErrorCode, request.Audience, ElapsedMs(sw));

            return SemanticEvaluationOutcome.Failed(
                AnalysisStatus.PendingSemantic,
                ex.ErrorCode,
                _options.PromptVersion,
                _options.Model,
                inputTokens: null,
                outputTokens: null,
                durationMs: ElapsedMs(sw));
        }
        catch (Exception ex) when (!ct.IsCancellationRequested)
        {
            sw.Stop();
            logger.LogError(
                ex,
                "Error inesperado al invocar IChatClient (audience={Audience}, durationMs={DurationMs})",
                request.Audience, ElapsedMs(sw));

            return SemanticEvaluationOutcome.Failed(
                AnalysisStatus.PendingSemantic,
                SemanticFailureCodes.ProviderError,
                _options.PromptVersion,
                _options.Model,
                inputTokens: null,
                outputTokens: null,
                durationMs: ElapsedMs(sw));
        }

        sw.Stop();

        var inputTokens = ToSafeInt(response.Usage?.InputTokenCount);
        var outputTokens = ToSafeInt(response.Usage?.OutputTokenCount);
        var modelName = string.IsNullOrWhiteSpace(response.ModelId) ? _options.Model : response.ModelId;
        var durationMs = ElapsedMs(sw);

        if (response.FinishReason == ChatFinishReason.ContentFilter ||
            response.FinishReason == ChatFinishReason.Length)
        {
            logger.LogWarning(
                "Respuesta de IA bloqueada o truncada: finishReason={FinishReason}, model={Model}, outTokens={OutTokens}",
                response.FinishReason, modelName, outputTokens);

            return SemanticEvaluationOutcome.Failed(
                AnalysisStatus.SemanticFailed,
                SemanticFailureCodes.BlockedOrTruncated,
                _options.PromptVersion,
                modelName,
                inputTokens,
                outputTokens,
                durationMs);
        }

        var missingMustHaves = request.DeterministicResult.MustHaveMatches
            .Where(m => !m.Matched)
            .Select(m => m.Skill)
            .ToList();

        var parsed = SemanticResponseParser.ParseAndValidate(response.Text, request.Audience, missingMustHaves);
        if (!parsed.IsSuccess || parsed.Detail is null)
        {
            logger.LogWarning(
                "Respuesta de IA no pasó validación de esquema: code={ErrorCode}, model={Model}, durationMs={DurationMs}",
                parsed.ErrorCode, modelName, durationMs);

            return SemanticEvaluationOutcome.Failed(
                AnalysisStatus.SemanticFailed,
                parsed.ErrorCode ?? SemanticFailureCodes.InvalidResponse,
                _options.PromptVersion,
                modelName,
                inputTokens,
                outputTokens,
                durationMs);
        }

        return SemanticEvaluationOutcome.Succeeded(
            parsed.Detail,
            _options.PromptVersion,
            modelName,
            inputTokens,
            outputTokens,
            durationMs);
    }

    private static int ElapsedMs(Stopwatch sw) =>
        (int)Math.Min(int.MaxValue, sw.ElapsedMilliseconds);

    private static int? ToSafeInt(long? value) =>
        value.HasValue ? (int)Math.Clamp(value.Value, 0L, int.MaxValue) : null;
}