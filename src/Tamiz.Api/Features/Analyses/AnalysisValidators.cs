using FluentValidation;

namespace Tamiz.Api.Features.Analyses;

public sealed class DeterministicPreviewRequestValidator : AbstractValidator<DeterministicPreviewRequest>
{
    public DeterministicPreviewRequestValidator()
    {
        RuleFor(x => x.CvDocumentId)
            .NotEmpty().WithMessage("CvDocumentId es obligatorio.");

        RuleFor(x => x.JobPostingId)
            .NotEmpty().WithMessage("JobPostingId es obligatorio.");
    }
}

public sealed class CreateAnalysisRequestValidator : AbstractValidator<CreateAnalysisRequest>
{
    public CreateAnalysisRequestValidator()
    {
        RuleFor(x => x.CvDocumentId)
            .NotEmpty().WithMessage("CvDocumentId es obligatorio.");

        RuleFor(x => x.JobPostingId)
            .NotEmpty().WithMessage("JobPostingId es obligatorio.");
    }
}