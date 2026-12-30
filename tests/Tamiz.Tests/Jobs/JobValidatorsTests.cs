using Tamiz.Api.Features.Jobs;

namespace Tamiz.Tests.Jobs;

public sealed class JobValidatorsTests
{
    private readonly CreateVacancyRequestValidator _vacancyValidator = new();
    private readonly CreateAdHocJobRequestValidator _adHocValidator = new();

    private const string ValidDescription =
        "Buscamos backend developer con experiencia construyendo APIs REST en .NET y PostgreSQL.";

    [Fact]
    public void VacancyValidator_RejectsOverlapBetweenMustHaveAndNiceToHave()
    {
        var request = new CreateVacancyRequest(
            "Backend .NET",
            "Tamiz",
            ValidDescription,
            ["ASP.NET Core", "PostgreSQL"],
            ["  asp.net   core "]);

        var result = _vacancyValidator.Validate(request);

        Assert.False(result.IsValid);
        Assert.Contains(result.Errors, e => e.PropertyName == "NiceToHaveSkills");
    }

    [Fact]
    public void VacancyValidator_RejectsOpenImmediatelyWithoutMustHaves()
    {
        var request = new CreateVacancyRequest(
            "Backend .NET",
            "Tamiz",
            ValidDescription,
            [],
            ["Docker"],
            OpenImmediately: true);

        var result = _vacancyValidator.Validate(request);

        Assert.False(result.IsValid);
        Assert.Contains(result.Errors, e => e.PropertyName == "MustHaveSkills");
    }

    [Fact]
    public void VacancyValidator_AllowsDraftWithoutMustHaves()
    {
        var request = new CreateVacancyRequest(
            "Backend .NET (borrador)",
            null,
            ValidDescription,
            [],
            [],
            PublicSlug: "  Backend-NET-2026 ",
            OpenImmediately: false);

        var result = _vacancyValidator.Validate(request);

        Assert.True(result.IsValid);
    }

    [Fact]
    public void AdHocValidator_AllowsEmptyOrNullSkillLists()
    {
        var request = new CreateAdHocJobRequest(
            "Oferta encontrada en portal",
            "Empresa X",
            ValidDescription);

        var result = _adHocValidator.Validate(request);

        Assert.True(result.IsValid);
    }
}