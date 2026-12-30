using Tamiz.Api.Services.Scoring;

namespace Tamiz.Tests.Scoring;

public sealed class SkillMatcherTests
{
    [Theory]
    [InlineData("css html javascript", "C", false)]
    [InlineData("experiencia con c# y c++", "C", false)]
    [InlineData("lenguaje c, algoritmos y punteros", "C", true)]
    [InlineData("trabajo con javascript y typescript", "Java", false)]
    [InlineData("backend en java 21 y spring boot", "Java", true)]
    [InlineData("uso de c# para apis", "C#", true)]
    [InlineData("contacto en empresa.net", ".NET", false)]
    [InlineData("desarrollo sobre .net 10", ".NET", true)]
    public void MatchSkill_RespectsWordAndSymbolBoundaries(
        string cvText,
        string skill,
        bool expectedMatch)
    {
        var normalized = SkillMatcher.NormalizeForMatching(cvText);
        var match = SkillMatcher.MatchSkill(normalized, skill);

        Assert.Equal(expectedMatch, match.Matched);
    }

    [Fact]
    public void MatchSkill_ResolvesSymmetricAliasesAndFlagsIt()
    {
        var cv = SkillMatcher.NormalizeForMatching("Bases de datos con Postgres y despliegue en K8s.");

        var postgres = SkillMatcher.MatchSkill(cv, "PostgreSQL");
        var kubernetes = SkillMatcher.MatchSkill(cv, "Kubernetes");

        Assert.True(postgres.Matched);
        Assert.True(postgres.MatchedViaAlias);
        Assert.Equal("postgres", postgres.MatchedAs);

        Assert.True(kubernetes.Matched);
        Assert.True(kubernetes.MatchedViaAlias);
        Assert.Equal("k8s", kubernetes.MatchedAs);
    }

    [Fact]
    public void MatchSkill_ResolvesConservativeDirectionalImplication_NotReverse()
    {
        var cvWithAspNetCore = SkillMatcher.NormalizeForMatching("APIs REST con ASP.NET Core 10.");
        var cvWithDotNetOnly = SkillMatcher.NormalizeForMatching("Aplicaciones de escritorio en .NET Framework.");

        var dotNetMatch = SkillMatcher.MatchSkill(cvWithAspNetCore, ".NET");
        Assert.True(dotNetMatch.Matched);
        Assert.True(dotNetMatch.MatchedViaAlias);

        var aspNetCoreMatch = SkillMatcher.MatchSkill(cvWithDotNetOnly, "ASP.NET Core");
        Assert.False(aspNetCoreMatch.Matched);
    }

    [Fact]
    public void ExtractDescriptionKeywords_AvoidsOverlapWithExplicitListsAndSubTerms()
    {
        var description = SkillMatcher.NormalizeForMatching(
            "Buscamos dev con ASP.NET Core, Entity Framework Core, SQL Server, Docker y consultas en Redis.");

        var (keywords, mode) = SkillMatcher.ExtractDescriptionKeywords(
            description,
            explicitMustHaveSkills: ["ASP.NET Core"],
            explicitNiceToHaveSkills: ["Docker"],
            maxTechKeywords: 30,
            maxFallbackKeywords: 20);

        Assert.Equal("TechTerms", mode);
        Assert.Contains("entity framework core", keywords);
        Assert.Contains("sql server", keywords);
        Assert.Contains("redis", keywords);

        Assert.DoesNotContain("asp.net core", keywords);
        Assert.DoesNotContain("asp.net", keywords);
        Assert.DoesNotContain("entity framework", keywords);
        Assert.DoesNotContain("sql", keywords);
        Assert.DoesNotContain("docker", keywords);
    }

    [Fact]
    public void ExtractDescriptionKeywords_FallsBackToGeneralTermsForNonTechPosting()
    {
        var description = SkillMatcher.NormalizeForMatching(
            "Se requiere facturación, cobranzas, atención telefónica y conciliación bancaria.");

        var (keywords, mode) = SkillMatcher.ExtractDescriptionKeywords(
            description,
            explicitMustHaveSkills: [],
            explicitNiceToHaveSkills: [],
            maxTechKeywords: 30,
            maxFallbackKeywords: 20);

        Assert.Equal("GeneralTerms", mode);
        Assert.Contains("facturacion", keywords);
        Assert.Contains("cobranzas", keywords);
        Assert.Contains("conciliacion", keywords);
    }
}