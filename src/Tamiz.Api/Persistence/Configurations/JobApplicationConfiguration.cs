using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Tamiz.Api.Domain.Entities;

namespace Tamiz.Api.Persistence.Configurations;

public sealed class JobApplicationConfiguration : IEntityTypeConfiguration<JobApplication>
{
    public void Configure(EntityTypeBuilder<JobApplication> builder)
    {
        builder.ToTable("JobApplications", t =>
        {
            t.HasCheckConstraint(
                "CK_JobApplications_Status",
                "\"Status\" IN ('New', 'Shortlisted', 'Interview', 'Rejected', 'Hired')");
        });

        builder.HasKey(a => a.Id);

        builder.Property(a => a.Status).HasConversion<string>().HasMaxLength(20).IsRequired();
        builder.Property(a => a.CreatedAt).IsRequired();
        builder.Property(a => a.UpdatedAt).IsRequired();

        builder.HasOne(a => a.JobPosting)
            .WithMany()
            .HasForeignKey(a => a.JobPostingId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(a => a.CvDocument)
            .WithMany()
            .HasForeignKey(a => a.CvDocumentId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(a => a.CandidateUser)
            .WithMany()
            .HasForeignKey(a => a.CandidateUserId)
            .OnDelete(DeleteBehavior.SetNull);

        builder.HasOne(a => a.LatestAnalysisRun)
            .WithMany()
            .HasForeignKey(a => a.LatestAnalysisRunId)
            .OnDelete(DeleteBehavior.SetNull);

        builder.HasIndex(a => new { a.JobPostingId, a.CvDocumentId }).IsUnique();
		
		builder.HasIndex(a => new { a.JobPostingId, a.CandidateUserId })
			.IsUnique()
			.HasFilter("\"CandidateUserId\" IS NOT NULL");

        builder.HasIndex(a => new { a.JobPostingId, a.Status, a.CreatedAt })
            .IsDescending(false, false, true);
    }
}