using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Tamiz.Api.Domain.Entities;

namespace Tamiz.Api.Persistence.Configurations;

public sealed class JobPostingConfiguration : IEntityTypeConfiguration<JobPosting>
{
    public void Configure(EntityTypeBuilder<JobPosting> builder)
    {
        builder.ToTable("JobPostings", t =>
        {
            t.HasCheckConstraint("CK_JobPostings_Kind", "\"Kind\" IN ('RecruiterVacancy', 'CandidateAdHoc')");
            t.HasCheckConstraint("CK_JobPostings_Status", "\"Status\" IN ('Draft', 'Open', 'Closed')");
            t.HasCheckConstraint("CK_JobPostings_AdHocNoSlug", "\"Kind\" <> 'CandidateAdHoc' OR \"PublicSlug\" IS NULL");
        });

        builder.HasKey(j => j.Id);

        builder.Property(j => j.Kind).HasConversion<string>().HasMaxLength(32).IsRequired();
        builder.Property(j => j.Status).HasConversion<string>().HasMaxLength(20).IsRequired();
        builder.Property(j => j.Title).HasMaxLength(200).IsRequired();
        builder.Property(j => j.CompanyName).HasMaxLength(150);
        builder.Property(j => j.PublicSlug).HasMaxLength(120);
        builder.Property(j => j.RawDescription).HasColumnType("text").IsRequired();
        builder.Property(j => j.MustHaveSkills).HasColumnType("text[]").IsRequired();
        builder.Property(j => j.NiceToHaveSkills).HasColumnType("text[]").IsRequired();
        builder.Property(j => j.ContentHash).HasColumnType("char(64)").IsRequired();
        builder.Property(j => j.CreatedAt).IsRequired();
        builder.Property(j => j.UpdatedAt).IsRequired();

        builder.HasOne(j => j.Owner)
            .WithMany()
            .HasForeignKey(j => j.OwnerId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasIndex(j => j.PublicSlug)
            .IsUnique()
            .HasFilter("\"PublicSlug\" IS NOT NULL");

        builder.HasIndex(j => new { j.OwnerId, j.Kind, j.Status, j.CreatedAt })
            .IsDescending(false, false, false, true);
    }
}