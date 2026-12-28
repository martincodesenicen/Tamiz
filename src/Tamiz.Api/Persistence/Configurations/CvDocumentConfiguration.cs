using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Tamiz.Api.Domain.Entities;

namespace Tamiz.Api.Persistence.Configurations;

public sealed class CvDocumentConfiguration : IEntityTypeConfiguration<CvDocument>
{
    public void Configure(EntityTypeBuilder<CvDocument> builder)
    {
        builder.ToTable("CvDocuments", t =>
        {
            t.HasCheckConstraint("CK_CvDocuments_SourceFormat", "\"SourceFormat\" IN ('Pdf', 'Docx', 'PlainText')");
            t.HasCheckConstraint("CK_CvDocuments_SizeBytes", "\"SizeBytes\" > 0");
            t.HasCheckConstraint("CK_CvDocuments_PageCount", "\"PageCount\" IS NULL OR \"PageCount\" > 0");
        });

        builder.HasKey(c => c.Id);

        builder.Property(c => c.Label).HasMaxLength(150).IsRequired();
        builder.Property(c => c.OriginalFileName).HasMaxLength(255).IsRequired();
        builder.Property(c => c.SourceFormat).HasConversion<string>().HasMaxLength(20).IsRequired();
        builder.Property(c => c.ContentHash).HasColumnType("char(64)").IsRequired();
        builder.Property(c => c.ExtractedText).HasColumnType("text").IsRequired();
        builder.Property(c => c.StoragePath).HasMaxLength(500);
        builder.Property(c => c.FormatWarnings)
            .HasColumnType("jsonb")
            .HasDefaultValueSql("'[]'::jsonb")
            .IsRequired();
        builder.Property(c => c.CreatedAt).IsRequired();

        builder.HasOne(c => c.Owner)
            .WithMany()
            .HasForeignKey(c => c.OwnerId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasIndex(c => new { c.OwnerId, c.ContentHash });
    }
}