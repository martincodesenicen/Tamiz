using Microsoft.Extensions.Options;
using Tamiz.Api.Services.Scoring;

namespace Tamiz.Tests.Scoring;

public sealed class DeterministicScorerTests
{
    private readonly DeterministicScorer _scorer = new(Options.Create(new ScoringOptions()));

    [Fact]
    public void Score_AppliesExactFormula_60_25_15()
    {
        var result = _scorer.Score(
            cvExtractedText: "Experiencia en C#, PostgreSQL, Docker, Git y Redis.",
            jobRawDescription: "Stack técnico: C#, PostgreSQL, Docker, Git, Redis, Kafka.",
            mustHaveSkills: ["C#", "PostgreSQL"],          // 2/2 = 100
            niceToHaveSkills: ["Docker", "Kubernetes"]);   // 1/2 = 50
        // Keywords restantes: git, kafka, redis -> 2/3 = 66.67
        // Esperado: 0.60*100 + 0.25*50 + 0.15*66.67 = 60 + 12.5 + 10.00 = 82.50

        Assert.Equal(100m, result.MustHaveScore);
        Assert.Equal(50m, result.NiceToHaveScore);
        Assert.Equal(66.67m, result.KeywordScore);
        Assert.Equal(82.50m, result.DeterministicScore);
        Assert.True(result.AllMustHavesMet);
        Assert.False(result.MustHaveCapApplied);
    }

    [Fact]
    public void Score_RedistributesTo80_20_WhenNiceToHaveListIsEmpty()
    {
        var result = _scorer.Score(
            cvExtractedText: "Backend con C# y Docker.",
            jobRawDescription: "Requisitos: C#, Docker y Redis.",
            mustHaveSkills: ["C#"], // 100
            niceToHaveSkills: []);  // vacío -> 80/20
        // Keywords restantes: docker, redis -> 1/2 = 50
        // Esperado: 0.80*100 + 0.20*50 = 90.00

        Assert.Null(result.NiceToHaveScore);
        Assert.Equal(0.80m, result.AppliedWeights.MustHaveWeight);
        Assert.Equal(0m, result.AppliedWeights.NiceToHaveWeight);
        Assert.Equal(0.20m, result.AppliedWeights.KeywordsWeight);
        Assert.Equal(90.00m, result.DeterministicScore);
    }

    [Fact]
    public void Score_UsesOnlyKeywordsAndNoCap_WhenBothSkillListsAreEmpty()
    {
        var result = _scorer.Score(
            cvExtractedText: "Desarrollador Python con FastAPI y Docker.",
            jobRawDescription: "Buscamos perfil con Python, FastAPI, Docker y AWS.",
            mustHaveSkills: [],
            niceToHaveSkills: []);

        Assert.Null(result.MustHaveScore);
        Assert.Null(result.NiceToHaveScore);
        Assert.Equal(1.00m, result.AppliedWeights.KeywordsWeight);
        Assert.Equal(75.00m, result.DeterministicScore);
        Assert.False(result.MustHaveCapApplied);
    }

    [Fact]
    public void CombineWithAi_AppliesSingleAndMultipleMissingMustHaveCaps()
    {
        // raw = 0.55*80 + 0.45*90 = 44 + 40.5 = 84.50
        var noCap = _scorer.CombineWithAi(80m, 90m, mustHavesTotal: 3, mustHavesMet: 3);
        var singleCap = _scorer.CombineWithAi(80m, 90m, mustHavesTotal: 3, mustHavesMet: 2);
        var multiCap = _scorer.CombineWithAi(80m, 90m, mustHavesTotal: 3, mustHavesMet: 1);

        Assert.Equal(84.50m, noCap.FinalScore);
        Assert.False(noCap.MustHaveCapApplied);

        Assert.Equal(84.50m, singleCap.RawCombinedScore);
        Assert.Equal(60m, singleCap.FinalScore);
        Assert.True(singleCap.MustHaveCapApplied);

        Assert.Equal(45m, multiCap.FinalScore);
        Assert.True(multiCap.MustHaveCapApplied);
    }

    [Fact]
    public void Score_RedactsUrlsAndEmailsBeforeMatching()
    {
        var result = _scorer.Score(
            cvExtractedText: "Contacto: dev.docker@gmail.com | https://github.com/usuario/kubernetes-demo",
            jobRawDescription: "Infraestructura moderna en la nube.",
            mustHaveSkills: ["Docker", "Kubernetes"],
            niceToHaveSkills: []);

        Assert.Equal(0, result.MustHavesMet);
        Assert.Equal(0m, result.DeterministicScore);
    }

    [Fact]
    public void Score_WhenOnlyTechSkillsExistInMustHave_DoesNotPadKeywordsWithNoise()
    {
        var result = _scorer.Score(
            cvExtractedText: "Experiencia con Excel y Power BI.",
            jobRawDescription: "Buscamos analista que domine Excel y Power BI para el equipo.",
            mustHaveSkills: ["Excel", "Power BI"],
            niceToHaveSkills: []);

        Assert.Equal("None", result.KeywordExtractionMode);
        Assert.Equal(0, result.KeywordsTotal);
        Assert.Equal(100m, result.DeterministicScore);
    }
}