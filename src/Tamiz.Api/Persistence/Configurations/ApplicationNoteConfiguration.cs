using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Tamiz.Api.Domain.Entities;

namespace Tamiz.Api.Persistence.Configurations;

public sealed class ApplicationNoteConfiguration : IEntityTypeConfiguration<ApplicationNote>
{
    public void Configure(EntityTypeBuilder<ApplicationNote> builder)
    {
        builder.ToTable("ApplicationNotes");

        builder.HasKey(n => n.Id);

        builder.Property(n => n.Body).HasMaxLength(2000).IsRequired();
        builder.Property(n => n.CreatedAt).IsRequired();

        builder.HasOne(n => n.JobApplication)
            .WithMany(a => a.Notes)
            .HasForeignKey(n => n.JobApplicationId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(n => n.Author)
            .WithMany()
            .HasForeignKey(n => n.AuthorId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasIndex(n => new { n.JobApplicationId, n.CreatedAt })
            .IsDescending(false, true);
    }
}