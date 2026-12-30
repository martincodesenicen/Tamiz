using FluentValidation;

namespace Tamiz.Api.Features.Jobs;

public static class JobValidationExtensions
{
    public static IRuleBuilderOptions<T, IReadOnlyList<string>?> ValidSkillList<T>(
        this IRuleBuilder<T, IReadOnlyList<string>?> ruleBuilder,
        string listDisplayName)
    {
        return ruleBuilder
            .Must(list => list is null || list.Count <= JobContentHelper.MaxSkillsPerList)
            .WithMessage($"{listDisplayName} no puede superar los {JobContentHelper.MaxSkillsPerList} elementos.")
            .Must(list => list is null || list.All(s =>
            {
                if (string.IsNullOrWhiteSpace(s))
                {
                    return false;
                }

                var normalized = JobContentHelper.NormalizeSkillForDisplay(s);
                return normalized.Length is > 0 and <= JobContentHelper.MaxSkillLength;
            }))
            .WithMessage($"Cada skill en {listDisplayName} debe tener entre 1 y {JobContentHelper.MaxSkillLength} caracteres.");
    }
}

public sealed class CreateVacancyRequestValidator : AbstractValidator<CreateVacancyRequest>
{
    public CreateVacancyRequestValidator()
    {
        RuleFor(x => x.Title)
            .NotEmpty().WithMessage("El título de la vacante es obligatorio.")
            .MaximumLength(200);

        RuleFor(x => x.CompanyName)
            .MaximumLength(150)
            .When(x => x.CompanyName is not null);

        RuleFor(x => x.RawDescription)
            .NotEmpty().WithMessage("La descripción es obligatoria.")
            .Must(d => JobContentHelper.NormalizeDescription(d).Length >= JobContentHelper.MinDescriptionLength)
            .WithMessage($"La descripción debe tener al menos {JobContentHelper.MinDescriptionLength} caracteres.")
            .Must(d => JobContentHelper.NormalizeDescription(d).Length <= JobContentHelper.MaxDescriptionLength)
            .WithMessage($"La descripción no puede superar los {JobContentHelper.MaxDescriptionLength} caracteres.");

        RuleFor(x => x.MustHaveSkills).ValidSkillList("MustHaveSkills");
        RuleFor(x => x.NiceToHaveSkills).ValidSkillList("NiceToHaveSkills");

        RuleFor(x => x)
            .Must(x => !JobContentHelper.HasOverlappingSkills(x.MustHaveSkills, x.NiceToHaveSkills))
            .WithMessage("Una misma skill no puede figurar en requisitos obligatorios y deseables a la vez.")
            .WithName("NiceToHaveSkills");

        RuleFor(x => x.MustHaveSkills)
            .Must(list => JobContentHelper.NormalizeSkillList(list).Count > 0)
            .When(x => x.OpenImmediately)
            .WithMessage("Para publicar la vacante como abierta debés incluir al menos un requisito obligatorio.");

        RuleFor(x => x.PublicSlug)
            .Must(slug => JobContentHelper.IsValidSlug(JobContentHelper.NormalizeSlug(slug)))
            .When(x => !string.IsNullOrWhiteSpace(x.PublicSlug))
            .WithMessage("El slug debe tener entre 3 y 120 caracteres y contener solo letras minúsculas, números y guiones simples (ej: backend-net-senior).");
    }
}

public sealed class CreateAdHocJobRequestValidator : AbstractValidator<CreateAdHocJobRequest>
{
    public CreateAdHocJobRequestValidator()
    {
        RuleFor(x => x.Title)
            .NotEmpty().WithMessage("El título de la oferta es obligatorio.")
            .MaximumLength(200);

        RuleFor(x => x.CompanyName)
            .MaximumLength(150)
            .When(x => x.CompanyName is not null);

        RuleFor(x => x.RawDescription)
            .NotEmpty().WithMessage("La descripción es obligatoria.")
            .Must(d => JobContentHelper.NormalizeDescription(d).Length >= JobContentHelper.MinDescriptionLength)
            .WithMessage($"La descripción debe tener al menos {JobContentHelper.MinDescriptionLength} caracteres.")
            .Must(d => JobContentHelper.NormalizeDescription(d).Length <= JobContentHelper.MaxDescriptionLength)
            .WithMessage($"La descripción no puede superar los {JobContentHelper.MaxDescriptionLength} caracteres.");

        RuleFor(x => x.MustHaveSkills).ValidSkillList("MustHaveSkills");
        RuleFor(x => x.NiceToHaveSkills).ValidSkillList("NiceToHaveSkills");

        RuleFor(x => x)
            .Must(x => !JobContentHelper.HasOverlappingSkills(x.MustHaveSkills, x.NiceToHaveSkills))
            .WithMessage("Una misma skill no puede figurar en requisitos obligatorios y deseables a la vez.")
            .WithName("NiceToHaveSkills");
    }
}

public sealed class UpdateJobRequestValidator : AbstractValidator<UpdateJobRequest>
{
    public UpdateJobRequestValidator()
    {
        RuleFor(x => x.Title)
            .NotEmpty().WithMessage("El título es obligatorio.")
            .MaximumLength(200);

        RuleFor(x => x.CompanyName)
            .MaximumLength(150)
            .When(x => x.CompanyName is not null);

        RuleFor(x => x.RawDescription)
            .NotEmpty().WithMessage("La descripción es obligatoria.")
            .Must(d => JobContentHelper.NormalizeDescription(d).Length >= JobContentHelper.MinDescriptionLength)
            .WithMessage($"La descripción debe tener al menos {JobContentHelper.MinDescriptionLength} caracteres.")
            .Must(d => JobContentHelper.NormalizeDescription(d).Length <= JobContentHelper.MaxDescriptionLength)
            .WithMessage($"La descripción no puede superar los {JobContentHelper.MaxDescriptionLength} caracteres.");

        RuleFor(x => x.MustHaveSkills).ValidSkillList("MustHaveSkills");
        RuleFor(x => x.NiceToHaveSkills).ValidSkillList("NiceToHaveSkills");

        RuleFor(x => x)
            .Must(x => !JobContentHelper.HasOverlappingSkills(x.MustHaveSkills, x.NiceToHaveSkills))
            .WithMessage("Una misma skill no puede figurar en requisitos obligatorios y deseables a la vez.")
            .WithName("NiceToHaveSkills");

        RuleFor(x => x.PublicSlug)
            .Must(slug => JobContentHelper.IsValidSlug(JobContentHelper.NormalizeSlug(slug)))
            .When(x => !string.IsNullOrWhiteSpace(x.PublicSlug))
            .WithMessage("El slug debe tener entre 3 y 120 caracteres y contener solo letras minúsculas, números y guiones simples.");
    }
}

public sealed class UpdateJobStatusRequestValidator : AbstractValidator<UpdateJobStatusRequest>
{
    public UpdateJobStatusRequestValidator()
    {
        RuleFor(x => x.Status)
            .NotEmpty().WithMessage("El estado es obligatorio.")
            .Must(s => JobContentHelper.TryParseStatus(s, out _))
            .WithMessage("El estado debe ser 'Draft', 'Open' o 'Closed'.");
    }
}