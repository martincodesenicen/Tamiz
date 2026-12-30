using FluentValidation;

namespace Tamiz.Api.Features.Cvs;

public sealed class CreatePlainTextCvRequestValidator : AbstractValidator<CreatePlainTextCvRequest>
{
    public CreatePlainTextCvRequestValidator()
    {
        RuleFor(x => x.Label)
            .NotEmpty().WithMessage("La etiqueta es obligatoria.")
            .MaximumLength(150);

        RuleFor(x => x.Text)
            .NotEmpty().WithMessage("El texto del CV es obligatorio.")
            .MinimumLength(30).WithMessage("El texto del CV debe tener al menos 30 caracteres.")
            .MaximumLength(40_000).WithMessage("El texto del CV no puede superar los 40.000 caracteres.");
    }
}