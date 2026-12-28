using Tamiz.Api.Domain.Enums;

namespace Tamiz.Api.Domain.Entities;

public sealed class JobApplication
{
    public Guid Id { get; set; }

    public Guid JobPostingId { get; set; }
    public JobPosting JobPosting { get; set; } = null!;

    public Guid CvDocumentId { get; set; }
    public CvDocument CvDocument { get; set; } = null!;

    public Guid? CandidateUserId { get; set; }
    public User? CandidateUser { get; set; }

    public Guid? LatestAnalysisRunId { get; set; }
    public AnalysisRun? LatestAnalysisRun { get; set; }

    public ApplicationStatus Status { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }

    public ICollection<ApplicationNote> Notes { get; set; } = [];
}