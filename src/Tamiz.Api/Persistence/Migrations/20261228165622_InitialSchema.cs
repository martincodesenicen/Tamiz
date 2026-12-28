using System;
using System.Collections.Generic;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Tamiz.Api.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class InitialSchema : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "Users",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    Email = table.Column<string>(type: "character varying(256)", maxLength: 256, nullable: false),
                    PasswordHash = table.Column<string>(type: "character varying(512)", maxLength: 512, nullable: false),
                    FullName = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: false),
                    Role = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Users", x => x.Id);
                    table.CheckConstraint("CK_Users_Role", "\"Role\" IN ('Candidate', 'Recruiter', 'Admin')");
                });

            migrationBuilder.CreateTable(
                name: "CvDocuments",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    OwnerId = table.Column<Guid>(type: "uuid", nullable: false),
                    Label = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: false),
                    OriginalFileName = table.Column<string>(type: "character varying(255)", maxLength: 255, nullable: false),
                    SourceFormat = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    SizeBytes = table.Column<int>(type: "integer", nullable: false),
                    PageCount = table.Column<int>(type: "integer", nullable: true),
                    ContentHash = table.Column<string>(type: "char(64)", nullable: false),
                    ExtractedText = table.Column<string>(type: "text", nullable: false),
                    StoragePath = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true),
                    FormatWarnings = table.Column<string>(type: "jsonb", nullable: false, defaultValueSql: "'[]'::jsonb"),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CvDocuments", x => x.Id);
                    table.CheckConstraint("CK_CvDocuments_PageCount", "\"PageCount\" IS NULL OR \"PageCount\" > 0");
                    table.CheckConstraint("CK_CvDocuments_SizeBytes", "\"SizeBytes\" > 0");
                    table.CheckConstraint("CK_CvDocuments_SourceFormat", "\"SourceFormat\" IN ('Pdf', 'Docx', 'PlainText')");
                    table.ForeignKey(
                        name: "FK_CvDocuments_Users_OwnerId",
                        column: x => x.OwnerId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "JobPostings",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    OwnerId = table.Column<Guid>(type: "uuid", nullable: false),
                    Kind = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    Status = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    Title = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    CompanyName = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: true),
                    PublicSlug = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: true),
                    RawDescription = table.Column<string>(type: "text", nullable: false),
                    MustHaveSkills = table.Column<List<string>>(type: "text[]", nullable: false),
                    NiceToHaveSkills = table.Column<List<string>>(type: "text[]", nullable: false),
                    ContentHash = table.Column<string>(type: "char(64)", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    UpdatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_JobPostings", x => x.Id);
                    table.CheckConstraint("CK_JobPostings_AdHocNoSlug", "\"Kind\" <> 'CandidateAdHoc' OR \"PublicSlug\" IS NULL");
                    table.CheckConstraint("CK_JobPostings_Kind", "\"Kind\" IN ('RecruiterVacancy', 'CandidateAdHoc')");
                    table.CheckConstraint("CK_JobPostings_Status", "\"Status\" IN ('Draft', 'Open', 'Closed')");
                    table.ForeignKey(
                        name: "FK_JobPostings_Users_OwnerId",
                        column: x => x.OwnerId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "AnalysisRuns",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    InitiatedByUserId = table.Column<Guid>(type: "uuid", nullable: false),
                    Audience = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    CvDocumentId = table.Column<Guid>(type: "uuid", nullable: false),
                    JobPostingId = table.Column<Guid>(type: "uuid", nullable: false),
                    CacheKey = table.Column<string>(type: "char(64)", nullable: false),
                    Status = table.Column<string>(type: "character varying(24)", maxLength: 24, nullable: false),
                    FailureReason = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: true),
                    DeterministicScore = table.Column<decimal>(type: "numeric(5,2)", precision: 5, scale: 2, nullable: false),
                    AiScore = table.Column<decimal>(type: "numeric(5,2)", precision: 5, scale: 2, nullable: true),
                    RawCombinedScore = table.Column<decimal>(type: "numeric(5,2)", precision: 5, scale: 2, nullable: false),
                    FinalScore = table.Column<decimal>(type: "numeric(5,2)", precision: 5, scale: 2, nullable: false),
                    MustHavesTotal = table.Column<int>(type: "integer", nullable: false),
                    MustHavesMet = table.Column<int>(type: "integer", nullable: false),
                    AllMustHavesMet = table.Column<bool>(type: "boolean", nullable: false),
                    ScoringVersion = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    PromptVersion = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    ModelName = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: true),
                    InputTokens = table.Column<int>(type: "integer", nullable: true),
                    OutputTokens = table.Column<int>(type: "integer", nullable: true),
                    DurationMs = table.Column<int>(type: "integer", nullable: true),
                    DeterministicDetail = table.Column<string>(type: "jsonb", nullable: false, defaultValueSql: "'{}'::jsonb"),
                    SemanticDetail = table.Column<string>(type: "jsonb", nullable: true),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AnalysisRuns", x => x.Id);
                    table.CheckConstraint("CK_AnalysisRuns_AiScore", "\"AiScore\" IS NULL OR (\"AiScore\" >= 0 AND \"AiScore\" <= 100)");
                    table.CheckConstraint("CK_AnalysisRuns_Audience", "\"Audience\" IN ('Candidate', 'Recruiter')");
                    table.CheckConstraint("CK_AnalysisRuns_DeterministicScore", "\"DeterministicScore\" >= 0 AND \"DeterministicScore\" <= 100");
                    table.CheckConstraint("CK_AnalysisRuns_FinalScore", "\"FinalScore\" >= 0 AND \"FinalScore\" <= 100");
                    table.CheckConstraint("CK_AnalysisRuns_MustHaves", "\"MustHavesTotal\" >= 0 AND \"MustHavesMet\" >= 0 AND \"MustHavesMet\" <= \"MustHavesTotal\"");
                    table.CheckConstraint("CK_AnalysisRuns_RawCombinedScore", "\"RawCombinedScore\" >= 0 AND \"RawCombinedScore\" <= 100");
                    table.CheckConstraint("CK_AnalysisRuns_Status", "\"Status\" IN ('Completed', 'PendingSemantic', 'SemanticFailed')");
                    table.ForeignKey(
                        name: "FK_AnalysisRuns_CvDocuments_CvDocumentId",
                        column: x => x.CvDocumentId,
                        principalTable: "CvDocuments",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_AnalysisRuns_JobPostings_JobPostingId",
                        column: x => x.JobPostingId,
                        principalTable: "JobPostings",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_AnalysisRuns_Users_InitiatedByUserId",
                        column: x => x.InitiatedByUserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "JobApplications",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    JobPostingId = table.Column<Guid>(type: "uuid", nullable: false),
                    CvDocumentId = table.Column<Guid>(type: "uuid", nullable: false),
                    CandidateUserId = table.Column<Guid>(type: "uuid", nullable: true),
                    LatestAnalysisRunId = table.Column<Guid>(type: "uuid", nullable: true),
                    Status = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    UpdatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_JobApplications", x => x.Id);
                    table.CheckConstraint("CK_JobApplications_Status", "\"Status\" IN ('New', 'Shortlisted', 'Interview', 'Rejected', 'Hired')");
                    table.ForeignKey(
                        name: "FK_JobApplications_AnalysisRuns_LatestAnalysisRunId",
                        column: x => x.LatestAnalysisRunId,
                        principalTable: "AnalysisRuns",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "FK_JobApplications_CvDocuments_CvDocumentId",
                        column: x => x.CvDocumentId,
                        principalTable: "CvDocuments",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_JobApplications_JobPostings_JobPostingId",
                        column: x => x.JobPostingId,
                        principalTable: "JobPostings",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_JobApplications_Users_CandidateUserId",
                        column: x => x.CandidateUserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                });

            migrationBuilder.CreateTable(
                name: "ApplicationNotes",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    JobApplicationId = table.Column<Guid>(type: "uuid", nullable: false),
                    AuthorId = table.Column<Guid>(type: "uuid", nullable: false),
                    Body = table.Column<string>(type: "character varying(2000)", maxLength: 2000, nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ApplicationNotes", x => x.Id);
                    table.ForeignKey(
                        name: "FK_ApplicationNotes_JobApplications_JobApplicationId",
                        column: x => x.JobApplicationId,
                        principalTable: "JobApplications",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_ApplicationNotes_Users_AuthorId",
                        column: x => x.AuthorId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_AnalysisRuns_CvDocumentId",
                table: "AnalysisRuns",
                column: "CvDocumentId");

            migrationBuilder.CreateIndex(
                name: "IX_AnalysisRuns_InitiatedByUserId_CacheKey_Status_CreatedAt",
                table: "AnalysisRuns",
                columns: new[] { "InitiatedByUserId", "CacheKey", "Status", "CreatedAt" },
                descending: new[] { false, false, false, true });

            migrationBuilder.CreateIndex(
                name: "IX_AnalysisRuns_InitiatedByUserId_JobPostingId_CreatedAt",
                table: "AnalysisRuns",
                columns: new[] { "InitiatedByUserId", "JobPostingId", "CreatedAt" },
                descending: new[] { false, false, true });

            migrationBuilder.CreateIndex(
                name: "IX_AnalysisRuns_JobPostingId",
                table: "AnalysisRuns",
                column: "JobPostingId");

            migrationBuilder.CreateIndex(
                name: "IX_ApplicationNotes_AuthorId",
                table: "ApplicationNotes",
                column: "AuthorId");

            migrationBuilder.CreateIndex(
                name: "IX_ApplicationNotes_JobApplicationId_CreatedAt",
                table: "ApplicationNotes",
                columns: new[] { "JobApplicationId", "CreatedAt" },
                descending: new[] { false, true });

            migrationBuilder.CreateIndex(
                name: "IX_CvDocuments_OwnerId_ContentHash",
                table: "CvDocuments",
                columns: new[] { "OwnerId", "ContentHash" });

            migrationBuilder.CreateIndex(
                name: "IX_JobApplications_CandidateUserId",
                table: "JobApplications",
                column: "CandidateUserId");

            migrationBuilder.CreateIndex(
                name: "IX_JobApplications_CvDocumentId",
                table: "JobApplications",
                column: "CvDocumentId");

            migrationBuilder.CreateIndex(
                name: "IX_JobApplications_JobPostingId_CvDocumentId",
                table: "JobApplications",
                columns: new[] { "JobPostingId", "CvDocumentId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_JobApplications_JobPostingId_Status_CreatedAt",
                table: "JobApplications",
                columns: new[] { "JobPostingId", "Status", "CreatedAt" },
                descending: new[] { false, false, true });

            migrationBuilder.CreateIndex(
                name: "IX_JobApplications_LatestAnalysisRunId",
                table: "JobApplications",
                column: "LatestAnalysisRunId");

            migrationBuilder.CreateIndex(
                name: "IX_JobPostings_OwnerId_Kind_Status_CreatedAt",
                table: "JobPostings",
                columns: new[] { "OwnerId", "Kind", "Status", "CreatedAt" },
                descending: new[] { false, false, false, true });

            migrationBuilder.CreateIndex(
                name: "IX_JobPostings_PublicSlug",
                table: "JobPostings",
                column: "PublicSlug",
                unique: true,
                filter: "\"PublicSlug\" IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_Users_Email",
                table: "Users",
                column: "Email",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "ApplicationNotes");

            migrationBuilder.DropTable(
                name: "JobApplications");

            migrationBuilder.DropTable(
                name: "AnalysisRuns");

            migrationBuilder.DropTable(
                name: "CvDocuments");

            migrationBuilder.DropTable(
                name: "JobPostings");

            migrationBuilder.DropTable(
                name: "Users");
        }
    }
}
