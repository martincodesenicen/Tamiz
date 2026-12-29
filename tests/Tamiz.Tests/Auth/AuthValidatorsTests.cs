using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.JsonWebTokens;
using Tamiz.Api.Common.Security;
using Tamiz.Api.Domain.Entities;
using Tamiz.Api.Domain.Enums;
using Tamiz.Api.Features.Auth;

namespace Tamiz.Tests.Auth;

public sealed class AuthValidatorsTests
{
    private readonly RegisterRequestValidator _validator = new();

    [Theory]
    [InlineData("Candidate")]
    [InlineData("Recruiter")]
    [InlineData("candidate")]
    [InlineData("RECRUITER")]
    public void RegisterValidator_AcceptsCandidateAndRecruiterRoles(string role)
    {
        var request = new RegisterRequest("ana@example.com", "ClaveSegura123", "Ana Pérez", role);
        var result = _validator.Validate(request);

        Assert.True(result.IsValid);
    }

    [Theory]
    [InlineData("Admin")]
    [InlineData("SuperUser")]
    [InlineData("")]
    public void RegisterValidator_RejectsAdminAndUnknownRoles(string role)
    {
        var request = new RegisterRequest("ana@example.com", "ClaveSegura123", "Ana Pérez", role);
        var result = _validator.Validate(request);

        Assert.False(result.IsValid);
        Assert.Contains(result.Errors, e => e.PropertyName == "Role");
    }

    [Fact]
    public void JwtTokenGenerator_EmbedsExpectedClaims()
    {
        var options = Options.Create(new JwtOptions
        {
            Issuer = "Tamiz.Api",
            Audience = "Tamiz.Client",
            SigningKey = "clave-super-secreta-solo-para-tests-unitarios-2026!",
            ExpirationMinutes = 60
        });

        var generator = new JwtTokenGenerator(options);
        var user = new User
        {
            Id = Guid.NewGuid(),
            Email = "dev@example.com",
            FullName = "Martín",
            Role = UserRole.Recruiter
        };

        var issued = generator.Generate(user);
        var parsed = new JsonWebTokenHandler().ReadJsonWebToken(issued.AccessToken);

        Assert.Equal(user.Id.ToString(), parsed.Subject);
        Assert.Equal("Recruiter", parsed.GetClaim("role").Value);
        Assert.Equal("Tamiz.Api", parsed.Issuer);
        Assert.Contains("Tamiz.Client", parsed.Audiences);
    }
}