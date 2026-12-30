using Tamiz.Api.Domain.Enums;

namespace Tamiz.Api.Features.Jobs;

public sealed record CreateVacancyRequest(
    string Title,
    string? CompanyName,
    string RawDescription,
    IReadOnlyList<string>? MustHaveSkills,
    IReadOnlyList<string>? NiceToHaveSkills,
    string? PublicSlug = null,
    bool OpenImmediately = false);

public sealed record CreateAdHocJobRequest(
    string Title,
    string? CompanyName,
    string RawDescription,
    IReadOnlyList<string>? MustHaveSkills = null,
    IReadOnlyList<string>? NiceToHaveSkills = null);

public sealed record UpdateJobRequest(
    string Title,
    string? CompanyName,
    string RawDescription,
    IReadOnlyList<string>? MustHaveSkills,
    IReadOnlyList<string>? NiceToHaveSkills,
    string? PublicSlug = null);

public sealed record UpdateJobStatusRequest(string Status);

public sealed record JobSummaryResponse(
    Guid Id,
    JobPostingKind Kind,
    JobPostingStatus Status,
    string Title,
    string? CompanyName,
    string? PublicSlug,
    int MustHaveCount,
    int NiceToHaveCount,
    string ContentHash,
    DateTimeOffset CreatedAt,
    DateTimeOffset UpdatedAt);

public sealed record JobDetailResponse(
    Guid Id,
    JobPostingKind Kind,
    JobPostingStatus Status,
    string Title,
    string? CompanyName,
    string? PublicSlug,
    string RawDescription,
    IReadOnlyList<string> MustHaveSkills,
    IReadOnlyList<string> NiceToHaveSkills,
    string ContentHash,
    DateTimeOffset CreatedAt,
    DateTimeOffset UpdatedAt);

public sealed record PublicJobSummaryResponse(
    Guid Id,
    string PublicSlug,
    string Title,
    string? CompanyName,
    int MustHaveCount,
    int NiceToHaveCount,
    DateTimeOffset UpdatedAt);

public sealed record PublicJobDetailResponse(
    Guid Id,
    string PublicSlug,
    string Title,
    string? CompanyName,
    string RawDescription,
    IReadOnlyList<string> MustHaveSkills,
    IReadOnlyList<string> NiceToHaveSkills,
    DateTimeOffset CreatedAt,
    DateTimeOffset UpdatedAt);