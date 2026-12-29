namespace Tamiz.Api.Common.Security;

public static class AuthorizationPolicies
{
    public const string RequireCandidate = "RequireCandidate";
    public const string RequireRecruiter = "RequireRecruiter";
    public const string RequireAdmin = "RequireAdmin";
    public const string RequireCandidateOrRecruiter = "RequireCandidateOrRecruiter";
}