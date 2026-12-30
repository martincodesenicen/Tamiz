using Tamiz.Api.Domain.Enums;

namespace Tamiz.Api.Features.Pipeline;

public static class PipelineRules
{
    public const int MaxBatchSize = 5;
    public const int BatchAiBudgetSeconds = 25;
    public const int MaxNoteLength = 2_000;

    public const string AwaitingRecruiterReview = "AWAITING_RECRUITER_REVIEW";
    public const string BatchTimeBudgetExceeded = "BATCH_TIME_BUDGET_EXCEEDED";

    public static bool CanTransition(ApplicationStatus current, ApplicationStatus target) =>
        (current, target) switch
        {
            (ApplicationStatus.New, ApplicationStatus.Shortlisted) => true,
            (ApplicationStatus.New, ApplicationStatus.Interview) => true,
            (ApplicationStatus.New, ApplicationStatus.Rejected) => true,
            (ApplicationStatus.Shortlisted, ApplicationStatus.Interview) => true,
            (ApplicationStatus.Shortlisted, ApplicationStatus.Rejected) => true,
            (ApplicationStatus.Shortlisted, ApplicationStatus.Hired) => true,
            (ApplicationStatus.Interview, ApplicationStatus.Shortlisted) => true,
            (ApplicationStatus.Interview, ApplicationStatus.Hired) => true,
            (ApplicationStatus.Interview, ApplicationStatus.Rejected) => true,
            (ApplicationStatus.Rejected, ApplicationStatus.New) => true,
            (ApplicationStatus.Rejected, ApplicationStatus.Shortlisted) => true,
            _ => false
        };

    public static bool TryParseStatus(string? rawStatus, out ApplicationStatus status)
    {
        switch (rawStatus?.Trim().ToLowerInvariant())
        {
            case "new":
                status = ApplicationStatus.New;
                return true;
            case "shortlisted":
                status = ApplicationStatus.Shortlisted;
                return true;
            case "interview":
                status = ApplicationStatus.Interview;
                return true;
            case "rejected":
                status = ApplicationStatus.Rejected;
                return true;
            case "hired":
                status = ApplicationStatus.Hired;
                return true;
            default:
                status = default;
                return false;
        }
    }
}