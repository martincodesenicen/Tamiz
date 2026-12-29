using Tamiz.Api.Domain.Enums;

namespace Tamiz.Api.Features.Auth;

public sealed record RegisterRequest(
    string Email,
    string Password,
    string FullName,
    string Role);

public sealed record LoginRequest(
    string Email,
    string Password);

public sealed record UserProfileResponse(
    Guid Id,
    string Email,
    string FullName,
    UserRole Role,
    DateTimeOffset CreatedAt);

public sealed record AuthResponse(
    string AccessToken,
    DateTimeOffset ExpiresAt,
    UserProfileResponse User);