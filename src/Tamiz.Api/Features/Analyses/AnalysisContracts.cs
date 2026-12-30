using Tamiz.Api.Services.Scoring;

namespace Tamiz.Api.Features.Analyses;

public sealed record DeterministicPreviewRequest(
    Guid CvDocumentId,
    Guid JobPostingId);

public sealed record DeterministicPreviewResponse(
    Guid CvDocumentId,
    Guid JobPostingId,
    string CvContentHash,
    string JobContentHash,
    DeterministicScoreResult Result);