using System.Security.Claims;
using Tamiz.Api.Domain.Enums;

namespace Tamiz.Api.Common.Security;

public static class ClaimsPrincipalExtensions
{
    public static Guid GetUserId(this ClaimsPrincipal principal)
    {
        var sub = principal.FindFirstValue("sub");
        if (!Guid.TryParse(sub, out var userId))
        {
            throw new UnauthorizedAccessException("El token no contiene un identificador de usuario válido.");
        }

        return userId;
    }

    public static UserRole GetUserRole(this ClaimsPrincipal principal)
    {
        var role = principal.FindFirstValue("role");
        if (!Enum.TryParse<UserRole>(role, ignoreCase: false, out var parsedRole))
        {
            throw new UnauthorizedAccessException("El token no contiene un rol válido.");
        }

        return parsedRole;
    }
}