using Tamiz.Api.Domain.Enums;

namespace Tamiz.Api.Domain.Entities;

public sealed class JobPosting
{
    public Guid Id { get; set; }
    public Guid OwnerId { get; set; }
    public User Owner { get; set; } = null!;

    public JobPostingKind Kind { get; set; }
    public JobPostingStatus Status { get; set; }
    public string Title { get; set; } = string.Empty;
    public string? CompanyName { get; set; }
    public string? PublicSlug { get; set; }
    public string RawDescription { get; set; } = string.Empty;
    public List<string> MustHaveSkills { get; set; } = [];
    public List<string> NiceToHaveSkills { get; set; } = [];
    public string ContentHash { get; set; } = string.Empty;
    public DateTimeOffset CreatedAt { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }
}