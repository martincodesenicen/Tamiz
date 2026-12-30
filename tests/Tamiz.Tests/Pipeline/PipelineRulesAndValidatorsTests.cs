using Tamiz.Api.Domain.Enums;
using Tamiz.Api.Features.Pipeline;

namespace Tamiz.Tests.Pipeline;

public sealed class PipelineRulesAndValidatorsTests
{
    [Theory]
    [InlineData(ApplicationStatus.New, ApplicationStatus.Shortlisted, true)]
    [InlineData(ApplicationStatus.New, ApplicationStatus.Interview, true)]
    [InlineData(ApplicationStatus.New, ApplicationStatus.Rejected, true)]
    [InlineData(ApplicationStatus.New, ApplicationStatus.Hired, false)]
    [InlineData(ApplicationStatus.Shortlisted, ApplicationStatus.Interview, true)]
    [InlineData(ApplicationStatus.Shortlisted, ApplicationStatus.Hired, true)]
    [InlineData(ApplicationStatus.Interview, ApplicationStatus.Hired, true)]
    [InlineData(ApplicationStatus.Interview, ApplicationStatus.Rejected, true)]
    [InlineData(ApplicationStatus.Rejected, ApplicationStatus.New, true)]
    [InlineData(ApplicationStatus.Rejected, ApplicationStatus.Shortlisted, true)]
    [InlineData(ApplicationStatus.Hired, ApplicationStatus.Rejected, false)]
    [InlineData(ApplicationStatus.Hired, ApplicationStatus.Interview, false)]
    [InlineData(ApplicationStatus.New, ApplicationStatus.New, false)]
    public void CanTransition_EnforcesPipelineLifecycle(
        ApplicationStatus current,
        ApplicationStatus target,
        bool expected)
    {
        Assert.Equal(expected, PipelineRules.CanTransition(current, target));
    }

    [Fact]
    public void BatchValidator_EnforcesMaxBatchSizeOfFiveAndValidGuids()
    {
        var validator = new BatchCreateApplicationsRequestValidator();

        var tooMany = new BatchCreateApplicationsRequest(
            Enumerable.Range(0, 6).Select(_ => Guid.NewGuid()).ToList());
        var withEmpty = new BatchCreateApplicationsRequest([Guid.NewGuid(), Guid.Empty]);
        var valid = new BatchCreateApplicationsRequest([Guid.NewGuid(), Guid.NewGuid()]);

        Assert.False(validator.Validate(tooMany).IsValid);
        Assert.False(validator.Validate(withEmpty).IsValid);
        Assert.True(validator.Validate(valid).IsValid);
    }

    [Fact]
    public void NoteValidator_RejectsBlankAndOversizedBodies()
    {
        var validator = new CreateApplicationNoteRequestValidator();

        Assert.False(validator.Validate(new CreateApplicationNoteRequest("   ")).IsValid);
        Assert.False(validator.Validate(new CreateApplicationNoteRequest(new string('a', 2_001))).IsValid);
        Assert.True(validator.Validate(new CreateApplicationNoteRequest("Buena explicación de índices en Postgres.")).IsValid);
    }
}