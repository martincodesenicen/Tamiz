using System.Security.Claims;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using Tamiz.Api.Common.Security;
using Tamiz.Api.Common.Validation;
using Tamiz.Api.Domain.Entities;
using Tamiz.Api.Domain.Enums;
using Tamiz.Api.Persistence;

namespace Tamiz.Api.Features.Auth;

public static class AuthEndpoints
{
    private static readonly User DummyUser = new();
    private static readonly string DummyPasswordHash =
        new PasswordHasher<User>().HashPassword(DummyUser, "tamiz-dummy-timing-shield");

    public static IEndpointRouteBuilder MapAuthEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/auth").WithTags("Auth");

        group.MapPost("/register", RegisterAsync)
            .AllowAnonymous()
            .AddEndpointFilter<ValidationFilter<RegisterRequest>>()
            .Produces<AuthResponse>(StatusCodes.Status201Created)
            .ProducesValidationProblem()
            .ProducesProblem(StatusCodes.Status409Conflict)
            .WithSummary("Registra un usuario con rol Candidate o Recruiter y devuelve su JWT.");

        group.MapPost("/login", LoginAsync)
            .AllowAnonymous()
            .AddEndpointFilter<ValidationFilter<LoginRequest>>()
            .Produces<AuthResponse>(StatusCodes.Status200OK)
            .ProducesValidationProblem()
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .WithSummary("Autentica credenciales y emite un JWT.");

        group.MapGet("/me", GetMeAsync)
            .RequireAuthorization()
            .Produces<UserProfileResponse>(StatusCodes.Status200OK)
            .ProducesProblem(StatusCodes.Status401Unauthorized)
            .WithSummary("Devuelve el perfil del usuario autenticado.");

        return app;
    }

    private static async Task<IResult> RegisterAsync(
        RegisterRequest request,
        TamizDbContext db,
        IPasswordHasher<User> passwordHasher,
        IJwtTokenGenerator tokenGenerator,
        ILoggerFactory loggerFactory,
        CancellationToken ct)
    {
        var logger = loggerFactory.CreateLogger("Tamiz.Auth");
        var normalizedEmail = request.Email.Trim().ToLowerInvariant();
        var trimmedRole = request.Role.Trim();

        UserRole role;
        if (string.Equals(trimmedRole, nameof(UserRole.Candidate), StringComparison.OrdinalIgnoreCase))
        {
            role = UserRole.Candidate;
        }
        else if (string.Equals(trimmedRole, nameof(UserRole.Recruiter), StringComparison.OrdinalIgnoreCase))
        {
            role = UserRole.Recruiter;
        }
        else
        {
            return Results.ValidationProblem(new Dictionary<string, string[]>
            {
                ["Role"] = ["El rol debe ser 'Candidate' o 'Recruiter'."]
            });
        }

        var emailExists = await db.Users.AnyAsync(u => u.Email == normalizedEmail, ct);
        if (emailExists)
        {
            return Results.Problem(
                statusCode: StatusCodes.Status409Conflict,
                title: "Email ya registrado",
                detail: "Ya existe una cuenta asociada a ese correo electrónico.");
        }

        var user = new User
        {
            Id = Guid.NewGuid(),
            Email = normalizedEmail,
            FullName = request.FullName.Trim(),
            Role = role,
            CreatedAt = DateTimeOffset.UtcNow
        };
        user.PasswordHash = passwordHasher.HashPassword(user, request.Password);

        db.Users.Add(user);

        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            return Results.Problem(
                statusCode: StatusCodes.Status409Conflict,
                title: "Email ya registrado",
                detail: "Ya existe una cuenta asociada a ese correo electrónico.");
        }

        var token = tokenGenerator.Generate(user);
        logger.LogInformation("Usuario registrado {UserId} con rol {Role}", user.Id, user.Role);

        return Results.Created("/api/auth/me", ToAuthResponse(user, token));
    }

    private static async Task<IResult> LoginAsync(
        LoginRequest request,
        TamizDbContext db,
        IPasswordHasher<User> passwordHasher,
        IJwtTokenGenerator tokenGenerator,
        ILoggerFactory loggerFactory,
        CancellationToken ct)
    {
        var logger = loggerFactory.CreateLogger("Tamiz.Auth");
        var normalizedEmail = request.Email.Trim().ToLowerInvariant();

        var user = await db.Users.FirstOrDefaultAsync(u => u.Email == normalizedEmail, ct);
        if (user is null)
        {
            _ = passwordHasher.VerifyHashedPassword(DummyUser, DummyPasswordHash, request.Password);
            return InvalidCredentials();
        }

        var verification = passwordHasher.VerifyHashedPassword(user, user.PasswordHash, request.Password);
        if (verification == PasswordVerificationResult.Failed)
        {
            logger.LogWarning("Intento de login fallido para usuario {UserId}", user.Id);
            return InvalidCredentials();
        }

        if (verification == PasswordVerificationResult.SuccessRehashNeeded)
        {
            user.PasswordHash = passwordHasher.HashPassword(user, request.Password);
            await db.SaveChangesAsync(ct);
        }

        var token = tokenGenerator.Generate(user);
        logger.LogInformation("Inicio de sesión exitoso para usuario {UserId}", user.Id);

        return Results.Ok(ToAuthResponse(user, token));
    }

    private static async Task<IResult> GetMeAsync(
        ClaimsPrincipal principal,
        TamizDbContext db,
        CancellationToken ct)
    {
        var userId = principal.GetUserId();

        var profile = await db.Users
            .AsNoTracking()
            .Where(u => u.Id == userId)
            .Select(u => new UserProfileResponse(u.Id, u.Email, u.FullName, u.Role, u.CreatedAt))
            .FirstOrDefaultAsync(ct);

        if (profile is null)
        {
            return Results.Problem(
                statusCode: StatusCodes.Status401Unauthorized,
                title: "Sesión inválida",
                detail: "La cuenta asociada al token ya no existe.");
        }

        return Results.Ok(profile);
    }

    private static IResult InvalidCredentials() =>
        Results.Problem(
            statusCode: StatusCodes.Status401Unauthorized,
            title: "Credenciales inválidas",
            detail: "El email o la contraseña son incorrectos.");

    private static AuthResponse ToAuthResponse(User user, IssuedToken token) =>
        new(
            token.AccessToken,
            token.ExpiresAt,
            new UserProfileResponse(user.Id, user.Email, user.FullName, user.Role, user.CreatedAt));
}