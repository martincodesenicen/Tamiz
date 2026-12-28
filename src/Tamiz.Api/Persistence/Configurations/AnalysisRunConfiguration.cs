using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Tamiz.Api.Domain.Entities;

namespace Tamiz.Api.Persistence.Configurations;

public sealed class AnalysisRunConfiguration : IEntityTypeConfiguration<AnalysisRun>
{
    public void Configure(EntityTypeBuilder<AnalysisRun> builder)
    {
        builder.ToTable("AnalysisRuns", t =>
        {
            t.HasCheckConstraint("CK_AnalysisRuns_Audience", "\"Audience\" IN ('Candidate', 'Recruiter')");
            t.HasCheckConstraint("CK_AnalysisRuns_Status", "\"Status\" IN ('Completed', 'PendingSemantic', 'SemanticFailed')");
            t.HasCheckConstraint("CK_AnalysisRuns_DeterministicScore", "\"DeterministicScore\" >= 0 AND \"DeterministicScore\" <= 100");
            t.HasCheckConstraint("CK_AnalysisRuns_AiScore", "\"AiScore\" IS NULL OR (\"AiScore\" >= 0 AND \"AiScore\" <= 100)");
            t.HasCheckConstraint("CK_AnalysisRuns_RawCombinedScore", "\"RawCombinedScore\" >= 0 AND \"RawCombinedScore\" <= 100");
            t.HasCheckConstraint("CK_AnalysisRuns_FinalScore", "\"FinalScore\" >= 0 AND \"FinalScore\" <= 100");
            t.HasCheckConstraint("CK_AnalysisRuns_MustHaves", "\"MustHavesTotal\" >= 0 AND \"MustHavesMet\" >= 0 AND \"MustHavesMet\" <= \"MustHavesTotal\"");
        });

        builder.HasKey(a => a.Id);

        builder.Property(a => a.Audience).HasConversion<string>().HasMaxLength(20).IsRequired();
        builder.Property(a => a.Status).HasConversion<string>().HasMaxLength(24).IsRequired();
        builder.Property(a => a.CacheKey).HasColumnType("char(64)").IsRequired();
        builder.Property(a => a.FailureReason).HasMaxLength(100);

        builder.Property(a => a.DeterministicScore).HasPrecision(5, 2).IsRequired();
        builder.Property(a => a.AiScore).HasPrecision(5, 2);
        builder.Property(a => a.RawCombinedScore).HasPrecision(5, 2).IsRequired();
        builder.Property(a => a.FinalScore).HasPrecision(5, 2).IsRequired();

        builder.Property(a => a.ScoringVersion).HasMaxLength(32).IsRequired();
        builder.Property(a => a.PromptVersion).HasMaxLength(32).IsRequired();
        builder.Property(a => a.ModelName).HasMaxLength(100);

        builder.Property(a => a.DeterministicDetail)
            .HasColumnType("jsonb")
            .HasDefaultValueSql("'{}'::jsonb")
            .IsRequired();
        builder.Property(a => a.SemanticDetail).HasColumnType("jsonb");
        builder.Property(a => a.CreatedAt).IsRequired();

        builder.HasOne(a => a.InitiatedByUser)
            .WithMany()
            .HasForeignKey(a => a.InitiatedByUserId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(a => a.CvDocument)
            .WithMany()
            .HasForeignKey(a => a.CvDocumentId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(a => a.JobPosting)
            .WithMany()
            .HasForeignKey(a => a.JobPostingId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasIndex(a => new { a.InitiatedByUserId, a.CacheKey, a.Status, a.CreatedAt })
            .IsDescending(false, false, false, true);

        builder.HasIndex(a => new { a.InitiatedByUserId, a.JobPostingId, a.CreatedAt })
            .IsDescending(false, false, true);
    }
}