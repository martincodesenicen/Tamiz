using Tamiz.Api.Domain.Enums;
using Tamiz.Api.Features.Jobs;

namespace Tamiz.Tests.Jobs;

public sealed class JobContentHelperTests
{
    [Fact]
    public void NormalizeSkillList_TrimsDeduplicatesAndRemovesInvisibleChars()
    {
        var result = JobContentHelper.NormalizeSkillList(
            ["  ASP.NET\u200B   Core ", "asp.net core", "PostgreSQL", "   ", "postgresql"]);

        Assert.Equal(["ASP.NET Core", "PostgreSQL"], result);
    }

    [Fact]
    public void ComputeContentHash_IgnoresSkillOrderAndWhitespaceDifferences()
    {
        var hashA = JobContentHelper.ComputeContentHash(
            "Desarrollador Backend con experiencia en APIs REST.",
            ["C#", "PostgreSQL"],
            ["Docker", "Redis"]);

        var hashB = JobContentHelper.ComputeContentHash(
            "desarrollador   backend con experiencia en apis rest.",
            ["postgresql", "c#"],
            ["REDIS", "docker"]);

        Assert.Equal(64, hashA.Length);
        Assert.Equal(hashA, hashB);
    }

    [Fact]
    public void ComputeContentHash_ChangesWhenSkillMovesBetweenMustAndNiceToHave()
    {
        var description = "Buscamos desarrollador backend .NET para producto B2B.";

        var hashAsMust = JobContentHelper.ComputeContentHash(description, ["C#", "Docker"], []);
        var hashAsNice = JobContentHelper.ComputeContentHash(description, ["C#"], ["Docker"]);

        Assert.NotEqual(hashAsMust, hashAsNice);
    }

    [Fact]
    public void ComputeContentHash_ChangesWhenSkillAddedWithoutChangingDescription()
    {
        var description = "Buscamos desarrollador backend .NET para producto B2B.";

        var before = JobContentHelper.ComputeContentHash(description, ["C#"], []);
        var after = JobContentHelper.ComputeContentHash(description, ["C#", "SQL"], []);

        Assert.NotEqual(before, after);
    }

    [Theory]
    [InlineData("backend-net-senior", true)]
    [InlineData("dev-2026", true)]
    [InlineData("ab", false)]
    [InlineData("backend--net", false)]
    [InlineData("-backend", false)]
    [InlineData("backend_net", false)]
    [InlineData("Backend Net", false)]
    public void IsValidSlug_EnforcesUrlSafeRules(string slug, bool expected)
    {
        Assert.Equal(expected, JobContentHelper.IsValidSlug(slug));
    }

    [Theory]
    [InlineData(JobPostingStatus.Draft, JobPostingStatus.Open, true)]
    [InlineData(JobPostingStatus.Draft, JobPostingStatus.Closed, true)]
    [InlineData(JobPostingStatus.Open, JobPostingStatus.Closed, true)]
    [InlineData(JobPostingStatus.Closed, JobPostingStatus.Open, true)]
    [InlineData(JobPostingStatus.Open, JobPostingStatus.Draft, false)]
    [InlineData(JobPostingStatus.Closed, JobPostingStatus.Draft, false)]
    [InlineData(JobPostingStatus.Open, JobPostingStatus.Open, false)]
    public void CanTransitionStatus_ValidatesAllowedLifecycle(
        JobPostingStatus current,
        JobPostingStatus target,
        bool expected)
    {
        Assert.Equal(expected, JobContentHelper.CanTransitionStatus(current, target));
    }
}