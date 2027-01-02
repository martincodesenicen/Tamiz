using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Tamiz.Api.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class UniqueCandidatePerJob : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateIndex(
                name: "IX_JobApplications_JobPostingId_CandidateUserId",
                table: "JobApplications",
                columns: new[] { "JobPostingId", "CandidateUserId" },
                unique: true,
                filter: "\"CandidateUserId\" IS NOT NULL");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_JobApplications_JobPostingId_CandidateUserId",
                table: "JobApplications");
        }
    }
}
