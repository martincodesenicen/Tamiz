using Microsoft.EntityFrameworkCore;
using Tamiz.Api.Domain.Entities;

namespace Tamiz.Api.Persistence;

public sealed class TamizDbContext(DbContextOptions<TamizDbContext> options) : DbContext(options)
{
    public DbSet<User> Users => Set<User>();
    public DbSet<CvDocument> CvDocuments => Set<CvDocument>();
    public DbSet<JobPosting> JobPostings => Set<JobPosting>();
    public DbSet<AnalysisRun> AnalysisRuns => Set<AnalysisRun>();
    public DbSet<JobApplication> JobApplications => Set<JobApplication>();
    public DbSet<ApplicationNote> ApplicationNotes => Set<ApplicationNote>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(TamizDbContext).Assembly);
    }
}