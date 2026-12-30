using FluentValidation;

namespace Tamiz.Api.Features.Pipeline;

public sealed class CreateApplicationRequestValidator : AbstractValidator<CreateApplicationRequest>
{
    public CreateApplicationRequestValidator()
    {
        RuleFor(x => x.CvDocumentId)
            .NotEmpty().WithMessage("CvDocumentId es obligatorio.");
    }
}

public sealed class BatchCreateApplicationsRequestValidator : AbstractValidator<BatchCreateApplicationsRequest>
{
    public BatchCreateApplicationsRequestValidator()
    {
        RuleFor(x => x.CvDocumentIds)
            .NotNull().WithMessage("CvDocumentIds es obligatorio.")
            .Must(list => list is not null && list.Count > 0)
            .WithMessage("Enviá al menos un CvDocumentId.")
            .Must(list => list is not null && list.Count <= PipelineRules.MaxBatchSize)
            .WithMessage($"El lote no puede superar los {PipelineRules.MaxBatchSize} CVs por solicitud.")
            .Must(list => list is not null && list.All(id => id != Guid.Empty))
            .WithMessage("Todos los CvDocumentIds deben ser identificadores válidos.");
    }
}

public sealed class ApplyToPublicJobRequestValidator : AbstractValidator<ApplyToPublicJobRequest>
{
    public ApplyToPublicJobRequestValidator()
    {
        RuleFor(x => x.CvDocumentId)
            .NotEmpty().WithMessage("CvDocumentId es obligatorio.");
    }
}

public sealed class UpdateApplicationStatusRequestValidator : AbstractValidator<UpdateApplicationStatusRequest>
{
    public UpdateApplicationStatusRequestValidator()
    {
        RuleFor(x => x.Status)
            .NotEmpty().WithMessage("El estado es obligatorio.")
            .Must(s => PipelineRules.TryParseStatus(s, out _))
            .WithMessage("El estado debe ser 'New', 'Shortlisted', 'Interview', 'Rejected' o 'Hired'.");
    }
}

public sealed class CreateApplicationNoteRequestValidator : AbstractValidator<CreateApplicationNoteRequest>
{
    public CreateApplicationNoteRequestValidator()
    {
        RuleFor(x => x.Body)
            .Must(body => !string.IsNullOrWhiteSpace(body))
            .WithMessage("La nota no puede estar vacía.")
            .Must(body => body is null || body.Trim().Length <= PipelineRules.MaxNoteLength)
            .WithMessage($"La nota no puede superar los {PipelineRules.MaxNoteLength} caracteres.");
    }
}