using Tamiz.Api.Domain.Enums;

namespace Tamiz.Api.Services.Parsing;

public sealed record FormatWarning(
    string Code,
    string Message,
    string Severity);

public sealed record ExtractedCvResult(
    CvSourceFormat SourceFormat,
    string ExtractedText,
    string ContentHash,
    int? PageCount,
    IReadOnlyList<FormatWarning> Warnings);

public sealed class InvalidDocumentException : Exception
{
    public string ErrorCode { get; }
    public IReadOnlyList<FormatWarning> Warnings { get; }

    public InvalidDocumentException(
        string errorCode,
        string message,
        IReadOnlyList<FormatWarning>? warnings = null)
        : base(message)
    {
        ErrorCode = errorCode;
        Warnings = warnings ?? [];
    }
}