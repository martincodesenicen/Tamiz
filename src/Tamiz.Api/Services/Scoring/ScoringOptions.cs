using System.ComponentModel.DataAnnotations;

namespace Tamiz.Api.Services.Scoring;

public sealed class ScoringOptions : IValidatableObject
{
    public const string SectionName = "Scoring";

    [Required]
    public string ScoringVersion { get; init; } = "det-v1.0";

    [Range(0.0, 1.0)]
    public decimal MustHaveWeight { get; init; } = 0.60m;

    [Range(0.0, 1.0)]
    public decimal NiceToHaveWeight { get; init; } = 0.25m;

    [Range(0.0, 1.0)]
    public decimal KeywordsWeight { get; init; } = 0.15m;

    [Range(0.0, 1.0)]
    public decimal DeterministicBlendWeight { get; init; } = 0.55m;

    [Range(0.0, 1.0)]
    public decimal AiBlendWeight { get; init; } = 0.45m;

    [Range(0.0, 100.0)]
    public decimal SingleMissingMustHaveCap { get; init; } = 60m;

    [Range(0.0, 100.0)]
    public decimal MultipleMissingMustHaveCap { get; init; } = 45m;

    [Range(5, 100)]
    public int MaxDescriptionKeywords { get; init; } = 30;

    [Range(5, 50)]
    public int MaxFallbackKeywords { get; init; } = 20;

    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        if (MustHaveWeight + NiceToHaveWeight + KeywordsWeight != 1.00m)
        {
            yield return new ValidationResult(
                "La suma de MustHaveWeight, NiceToHaveWeight y KeywordsWeight debe ser exactamente 1.00.",
                [nameof(MustHaveWeight), nameof(NiceToHaveWeight), nameof(KeywordsWeight)]);
        }

        if (DeterministicBlendWeight + AiBlendWeight != 1.00m)
        {
            yield return new ValidationResult(
                "La suma de DeterministicBlendWeight y AiBlendWeight debe ser exactamente 1.00.",
                [nameof(DeterministicBlendWeight), nameof(AiBlendWeight)]);
        }

        if (MultipleMissingMustHaveCap > SingleMissingMustHaveCap)
        {
            yield return new ValidationResult(
                "MultipleMissingMustHaveCap no puede ser mayor que SingleMissingMustHaveCap.",
                [nameof(MultipleMissingMustHaveCap), nameof(SingleMissingMustHaveCap)]);
        }
    }
}