using FluentValidation;
using Tamiz.Api.Domain.Enums;

namespace Tamiz.Api.Features.Auth;

public sealed class RegisterRequestValidator : AbstractValidator<RegisterRequest>
{
    public RegisterRequestValidator()
    {
        RuleFor(x => x.Email)
            .NotEmpty().WithMessage("El email es obligatorio.")
            .MaximumLength(256)
            .EmailAddress().WithMessage("El email no tiene un formato válido.");

        RuleFor(x => x.Password)
            .NotEmpty().WithMessage("La contraseña es obligatoria.")
            .MinimumLength(8).WithMessage("La contraseña debe tener al menos 8 caracteres.")
            .MaximumLength(128);

        RuleFor(x => x.FullName)
            .NotEmpty().WithMessage("El nombre completo es obligatorio.")
            .MaximumLength(150);

        RuleFor(x => x.Role)
            .NotEmpty().WithMessage("El rol es obligatorio.")
            .Must(BeAllowedSelfRegistrationRole)
            .WithMessage("El rol debe ser 'Candidate' o 'Recruiter'.");
    }

    private static bool BeAllowedSelfRegistrationRole(string? role) =>
        string.Equals(role?.Trim(), nameof(UserRole.Candidate), StringComparison.OrdinalIgnoreCase) ||
        string.Equals(role?.Trim(), nameof(UserRole.Recruiter), StringComparison.OrdinalIgnoreCase);
}

public sealed class LoginRequestValidator : AbstractValidator<LoginRequest>
{
    public LoginRequestValidator()
    {
        RuleFor(x => x.Email)
            .NotEmpty().WithMessage("El email es obligatorio.")
            .MaximumLength(256)
            .EmailAddress().WithMessage("El email no tiene un formato válido.");

        RuleFor(x => x.Password)
            .NotEmpty().WithMessage("La contraseña es obligatoria.")
            .MaximumLength(128);
    }
}