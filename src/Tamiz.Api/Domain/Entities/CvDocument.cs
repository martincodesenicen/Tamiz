using Tamiz.Api.Domain.Enums;

namespace Tamiz.Api.Domain.Entities;

public sealed class CvDocument
{
    public Guid Id { get; set; }
    public Guid OwnerId { get; set; }
    public User Owner { get; set; } = null!;

    public string Label { get; set; } = string.Empty;
    public string OriginalFileName { get; set; } = string.Empty;
    public CvSourceFormat SourceFormat { get; set; }
    public int SizeBytes { get; set; }
    public int? PageCount { get; set; }
    public string ContentHash { get; set; } = string.Empty;
    public string ExtractedText { get; set; } = string.Empty;
    public string? StoragePath { get; set; }
    public string FormatWarnings { get; set; } = "[]";
    public DateTimeOffset CreatedAt { get; set; }
}