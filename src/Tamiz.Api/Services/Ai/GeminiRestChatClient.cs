using System.Net;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.AI;
using Microsoft.Extensions.Options;

namespace Tamiz.Api.Services.Ai;

public sealed class GeminiRestChatClient : IChatClient
{
    private readonly HttpClient _httpClient;
    private readonly AiOptions _options;
    private readonly ChatClientMetadata _metadata;

    public GeminiRestChatClient(HttpClient httpClient, IOptions<AiOptions> options)
    {
        _httpClient = httpClient;
        _options = options.Value;

        var baseUri = new Uri(_options.BaseUrl.TrimEnd('/') + "/");
        _httpClient.BaseAddress = baseUri;
        // El timeout real lo gobierna el CancellationTokenSource en ChatClientSemanticEvaluator.
        _httpClient.Timeout = Timeout.InfiniteTimeSpan;

        _metadata = new ChatClientMetadata("Gemini", baseUri, _options.Model);
    }

    public async Task<ChatResponse> GetResponseAsync(
        IEnumerable<ChatMessage> messages,
        ChatOptions? options = null,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(_options.ApiKey) || string.IsNullOrWhiteSpace(options?.ModelId ?? _options.Model))
        {
            throw new AiProviderException(
                SemanticFailureCodes.NotConfigured,
                "Falta configurar Ai:ApiKey o Ai:Model.");
        }

        var model = options?.ModelId ?? _options.Model;
        var messageList = messages as IReadOnlyList<ChatMessage> ?? messages.ToList();

        var systemTexts = messageList
            .Where(m => m.Role == ChatRole.System && !string.IsNullOrWhiteSpace(m.Text))
            .Select(m => m.Text)
            .ToList();

        var contents = messageList
            .Where(m => m.Role != ChatRole.System && !string.IsNullOrWhiteSpace(m.Text))
            .Select(m => new
            {
                role = m.Role == ChatRole.Assistant ? "model" : "user",
                parts = new[] { new { text = m.Text } }
            })
            .ToList();

        var generationConfig = new Dictionary<string, object>
        {
            ["temperature"] = options?.Temperature ?? _options.Temperature,
            ["maxOutputTokens"] = options?.MaxOutputTokens ?? _options.MaxOutputTokens
        };

        if (options?.ResponseFormat is ChatResponseFormatJson)
        {
            generationConfig["responseMimeType"] = "application/json";
        }

        var payload = new Dictionary<string, object>
        {
            ["contents"] = contents,
            ["generationConfig"] = generationConfig
        };

        if (systemTexts.Count > 0)
        {
            payload["system_instruction"] = new
            {
                parts = new[] { new { text = string.Join("\n\n", systemTexts) } }
            };
        }

        var relativePath = $"models/{Uri.EscapeDataString(model)}:generateContent";
        using var request = new HttpRequestMessage(HttpMethod.Post, relativePath)
        {
            Content = new StringContent(JsonSerializer.Serialize(payload), Encoding.UTF8, "application/json")
        };
        // La API key viaja en header (nunca en query string para no filtrarse en logs de red).
        request.Headers.Add("x-goog-api-key", _options.ApiKey);

        HttpResponseMessage response;
        try
        {
            response = await _httpClient.SendAsync(request, HttpCompletionOption.ResponseContentRead, cancellationToken);
        }
        catch (HttpRequestException ex)
        {
            throw new AiProviderException(
                SemanticFailureCodes.ProviderError,
                "Error de red al comunicarse con Gemini.",
                ex);
        }

        using (response)
        {
            if (response.StatusCode == HttpStatusCode.TooManyRequests)
            {
                throw new AiProviderException(
                    SemanticFailureCodes.RateLimited,
                    "Límite de tasa alcanzado en Gemini (HTTP 429).");
            }

            if (!response.IsSuccessStatusCode)
            {
                throw new AiProviderException(
                    SemanticFailureCodes.ProviderError,
                    $"Gemini devolvió HTTP {(int)response.StatusCode}.");
            }

            var rawBody = await response.Content.ReadAsStringAsync(cancellationToken);
            return ParseGeminiResponse(rawBody, model);
        }
    }

    public IAsyncEnumerable<ChatResponseUpdate> GetStreamingResponseAsync(
        IEnumerable<ChatMessage> messages,
        ChatOptions? options = null,
        CancellationToken cancellationToken = default) =>
        throw new NotSupportedException("El modo streaming no está habilitado en Tamiz.");

    public object? GetService(Type serviceType, object? serviceKey = null)
    {
        ArgumentNullException.ThrowIfNull(serviceType);
        if (serviceKey is not null)
        {
            return null;
        }

        return serviceType == typeof(ChatClientMetadata) ? _metadata :
               serviceType.IsInstanceOfType(this) ? this :
               null;
    }

    public void Dispose()
    {
        // El ciclo de vida de HttpClient lo administra IHttpClientFactory.
    }

    private static ChatResponse ParseGeminiResponse(string rawBody, string fallbackModel)
    {
        JsonDocument doc;
        try
        {
            doc = JsonDocument.Parse(rawBody);
        }
        catch (JsonException ex)
        {
            throw new AiProviderException(
                SemanticFailureCodes.ProviderError,
                "Respuesta JSON malformada desde Gemini.",
                ex);
        }

        using (doc)
        {
            var root = doc.RootElement;
            var modelVersion = root.TryGetProperty("modelVersion", out var mv) && mv.ValueKind == JsonValueKind.String
                ? mv.GetString()
                : fallbackModel;

            UsageDetails? usage = null;
            if (root.TryGetProperty("usageMetadata", out var um) && um.ValueKind == JsonValueKind.Object)
            {
                var inputTokens = TryGetInt64(um, "promptTokenCount");
                var outputTokens = TryGetInt64(um, "candidatesTokenCount");
                var totalTokens = TryGetInt64(um, "totalTokenCount");

                usage = new UsageDetails
                {
                    InputTokenCount = inputTokens,
                    OutputTokenCount = outputTokens,
                    TotalTokenCount = totalTokens
                };
            }

            if (!root.TryGetProperty("candidates", out var candidates) ||
                candidates.ValueKind != JsonValueKind.Array ||
                candidates.GetArrayLength() == 0)
            {
                return new ChatResponse(new ChatMessage(ChatRole.Assistant, string.Empty))
                {
                    ModelId = modelVersion,
                    Usage = usage,
                    FinishReason = ChatFinishReason.ContentFilter
                };
            }

            var first = candidates[0];
            var finishReason = MapFinishReason(first);

            var sb = new StringBuilder();
            if (first.TryGetProperty("content", out var content) &&
                content.TryGetProperty("parts", out var parts) &&
                parts.ValueKind == JsonValueKind.Array)
            {
                foreach (var part in parts.EnumerateArray())
                {
                    // Ignora partes internas de razonamiento si el modelo las devuelve.
                    if (part.TryGetProperty("thought", out var thought) && thought.ValueKind == JsonValueKind.True)
                    {
                        continue;
                    }

                    if (part.TryGetProperty("text", out var textProp) && textProp.ValueKind == JsonValueKind.String)
                    {
                        sb.Append(textProp.GetString());
                    }
                }
            }

            return new ChatResponse(new ChatMessage(ChatRole.Assistant, sb.ToString()))
            {
                ModelId = modelVersion,
                Usage = usage,
                FinishReason = finishReason
            };
        }
    }

    private static ChatFinishReason? MapFinishReason(JsonElement candidate)
    {
        if (!candidate.TryGetProperty("finishReason", out var fr) || fr.ValueKind != JsonValueKind.String)
        {
            return null;
        }

        return fr.GetString()?.ToUpperInvariant() switch
        {
            "STOP" => ChatFinishReason.Stop,
            "MAX_TOKENS" => ChatFinishReason.Length,
            _ => ChatFinishReason.ContentFilter
        };
    }

    private static long? TryGetInt64(JsonElement obj, string propertyName) =>
        obj.TryGetProperty(propertyName, out var prop) && prop.TryGetInt64(out var val) ? val : null;
}