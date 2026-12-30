using Tamiz.Api.Domain.Enums;
using Tamiz.Api.Services.Ai;

namespace Tamiz.Tests.Analysis;

public sealed class SemanticResponseParserTests
{
    [Fact]
    public void ParseAndValidate_CandidateJsonWithCodeFence_ParsesAndFiltersHallucinatedEquivalences()
    {
        var json = """
            ```json
            {
              "technicalEquivalenceScore": 30,
              "evidenceDepthScore": 25,
              "roleCoherenceScore": 20,
              "possibleMustHaveEquivalences": [
                {
                  "missingSkill": "ASP.NET Core",
                  "equivalentInCv": "APIs REST con C#",
                  "evidenceQuote": "Diseñé APIs REST con C# para gestión de stock.",
                  "confidence": "high"
                },
                {
                  "missingSkill": "Kubernetes",
                  "equivalentInCv": "Docker Compose",
                  "evidenceQuote": "Contenedores en local.",
                  "confidence": "low"
                }
              ],
              "readabilityNotes": ["El CV no presenta problemas de lectura."],
              "improvementSuggestions": ["Cuantificar la latencia reducida en tus APIs."],
              "achievementRewrites": [
                {
                  "originalExcerpt": "Hice APIs en C#",
                  "suggestedRewrite": "Desarrollé APIs REST en C# con pruebas unitarias.",
                  "rationale": "Aporta claridad técnica y precisión."
                }
              ]
            }
            ```
            """;

        var result = SemanticResponseParser.ParseAndValidate(
            json,
            AnalysisAudience.Candidate,
            missingMustHaveSkills: ["ASP.NET Core"]);

        Assert.True(result.IsSuccess);
        Assert.NotNull(result.Detail);
        Assert.Equal(75m, result.Detail.SubScores.Total);
        Assert.Single(result.Detail.PossibleMustHaveEquivalences);
        Assert.Equal("ASP.NET Core", result.Detail.PossibleMustHaveEquivalences[0].MissingSkill);
        Assert.Single(result.Detail.ImprovementSuggestions);
        Assert.Single(result.Detail.AchievementRewrites);
        Assert.Null(result.Detail.ExecutiveSummary);
    }

    [Fact]
    public void ParseAndValidate_RejectsOutOfRangeOrMissingSubScores()
    {
        var outOfRange = """
            {
              "technicalEquivalenceScore": 45,
              "evidenceDepthScore": 20,
              "roleCoherenceScore": 20,
              "executiveSummary": "Resumen válido.",
              "interviewQuestions": [{ "question": "¿Cómo manejás errores?", "gapOrFocus": "Resiliencia" }]
            }
            """;

        var missingScore = """
            {
              "evidenceDepthScore": 20,
              "roleCoherenceScore": 20,
              "executiveSummary": "Resumen válido.",
              "interviewQuestions": [{ "question": "¿Cómo manejás errores?", "gapOrFocus": "Resiliencia" }]
            }
            """;

        Assert.Equal(SemanticFailureCodes.SchemaInvalid,
            SemanticResponseParser.ParseAndValidate(outOfRange, AnalysisAudience.Recruiter, []).ErrorCode);
        Assert.Equal(SemanticFailureCodes.SchemaInvalid,
            SemanticResponseParser.ParseAndValidate(missingScore, AnalysisAudience.Recruiter, []).ErrorCode);
    }

    [Fact]
    public void ParseAndValidate_RecruiterRequiresExecutiveSummaryAndQuestions()
    {
        var incomplete = """
            {
              "technicalEquivalenceScore": 25,
              "evidenceDepthScore": 20,
              "roleCoherenceScore": 15,
              "executiveSummary": "",
              "interviewQuestions": []
            }
            """;

        var parsed = SemanticResponseParser.ParseAndValidate(incomplete, AnalysisAudience.Recruiter, []);

        Assert.False(parsed.IsSuccess);
        Assert.Equal(SemanticFailureCodes.SchemaInvalid, parsed.ErrorCode);
    }

    [Fact]
    public void ParseAndValidate_InvalidJson_ReturnsInvalidResponse()
    {
        var parsed = SemanticResponseParser.ParseAndValidate("no soy json", AnalysisAudience.Candidate, []);

        Assert.False(parsed.IsSuccess);
        Assert.Equal(SemanticFailureCodes.InvalidResponse, parsed.ErrorCode);
    }
}