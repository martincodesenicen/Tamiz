namespace Tamiz.Api.Domain.Enums;

public enum UserRole
{
    Candidate,
    Recruiter,
    Admin
}

public enum CvSourceFormat
{
    Pdf,
    Docx,
    PlainText
}

public enum JobPostingKind
{
    RecruiterVacancy,
    CandidateAdHoc
}

public enum JobPostingStatus
{
    Draft,
    Open,
    Closed
}

public enum AnalysisAudience
{
    Candidate,
    Recruiter
}

public enum AnalysisStatus
{
    Completed,
    PendingSemantic,
    SemanticFailed
}

public enum ApplicationStatus
{
    New,
    Shortlisted,
    Interview,
    Rejected,
    Hired
}