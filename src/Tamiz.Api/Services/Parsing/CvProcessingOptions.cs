using System.ComponentModel.DataAnnotations;

namespace Tamiz.Api.Services.Parsing;

public sealed class CvProcessingOptions
{
    public const string SectionName = "CvProcessing";

    // Vercel Functions impone un límite de body de 4.5 MB; 4 MB deja margen para multipart.
    [Range(65_536, 4_194_304)]
    public int MaxFileSizeBytes { get; init; } = 4 * 1024 * 1024;

    [Range(1, 50)]
    public int MaxPages { get; init; } = 15;

    [Range(1_000, 200_000)]
    public int MaxExtractedChars { get; init; } = 40_000;

    [Range(20, 500)]
    public int MinAlphanumericChars { get; init; } = 30;

    [Range(10, 1_000)]
    public int MaxDocxEntries { get; init; } = 200;

    [Range(1_048_576, 52_428_800)]
    public int MaxDocxUncompressedBytes { get; init; } = 20 * 1024 * 1024;

    [Range(262_144, 20_971_520)]
    public int MaxDocxEntryBytes { get; init; } = 5 * 1024 * 1024;
}