using System.ComponentModel.DataAnnotations;

namespace Tamiz.Api.Services.Ai;

public sealed class AiOptions
{
    public const string SectionName = "Ai";

    public bool Enabled { get; init; } = true;

    [Required]
    public string Provider { get; init; } = "Gemini";

    // No es [Required] al arranque para que la API pueda degradar a PendingSemantic
    // si aún no se configuró la clave en un entorno de preview.
    public string? ApiKey { get; init; }

    public string Model { get; init; } = string.Empty;

    [Required]
    public string BaseUrl { get; init; } = "https://generativelanguage.googleapis.com/v1beta/";

    [Range(3, 60)]
    public int TimeoutSeconds { get; init; } = 20;

    [Range(256, 4096)]
    public int MaxOutputTokens { get; init; } = 1800;

    [Range(1_000, 40_000)]
    public int MaxCvInputChars { get; init; } = 24_000;

    [Range(500, 25_000)]
    public int MaxJobInputChars { get; init; } = 12_000;

    [Range(0.0, 1.0)]
    public float Temperature { get; init; } = 0.1f;

    [Required]
    public string PromptVersion { get; init; } = "sem-v1.0";
}