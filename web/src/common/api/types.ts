export type ApiNumber = number | string;

export type UserRole = 'Candidate' | 'Recruiter' | 'Admin';
export type CvSourceFormat = 'Pdf' | 'Docx' | 'PlainText';
export type JobPostingKind = 'RecruiterVacancy' | 'CandidateAdHoc';
export type JobPostingStatus = 'Draft' | 'Open' | 'Closed';
export type AnalysisAudience = 'Candidate' | 'Recruiter';
export type AnalysisStatus = 'Completed' | 'PendingSemantic' | 'SemanticFailed';
export type ApplicationStatus = 'New' | 'Shortlisted' | 'Interview' | 'Rejected' | 'Hired';

export interface PagedResponse<T> {
  items: T[];
  page: ApiNumber;
  pageSize: ApiNumber;
  totalItems: ApiNumber;
  totalPages: ApiNumber;
}

export interface ProblemDetails {
  type?: string | null;
  title?: string | null;
  status?: ApiNumber | null;
  detail?: string | null;
  instance?: string | null;
}

export interface HttpValidationProblemDetails extends ProblemDetails {
  errors?: Record<string, string[]>;
}

export interface HealthResponse {
  status?: string;
  database?: string;
  timestamp?: string;
  [key: string]: unknown;
}

export interface RegisterRequest {
  email: string;
  password: string;
  fullName: string;
  role: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface UserProfileResponse {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  createdAt: string;
}

export interface AuthResponse {
  accessToken: string;
  expiresAt: string;
  user: UserProfileResponse;
}

export interface FormatWarning {
  code: string;
  message: string;
  severity: string;
}

export interface CreatePlainTextCvRequest {
  label: string;
  text: string;
}

export interface CvSummaryResponse {
  id: string;
  label: string;
  originalFileName: string;
  sourceFormat: CvSourceFormat;
  sizeBytes: ApiNumber;
  pageCount: ApiNumber | null;
  contentHash: string;
  warningCount: ApiNumber;
  createdAt: string;
}

export interface CvDetailResponse {
  id: string;
  label: string;
  originalFileName: string;
  sourceFormat: CvSourceFormat;
  sizeBytes: ApiNumber;
  pageCount: ApiNumber | null;
  contentHash: string;
  extractedText: string;
  formatWarnings: FormatWarning[];
  isDuplicateForOwner: boolean;
  createdAt: string;
}

export interface CreateVacancyRequest {
  title: string;
  companyName: string | null;
  rawDescription: string;
  mustHaveSkills: string[] | null;
  niceToHaveSkills: string[] | null;
  publicSlug?: string | null;
  openImmediately?: boolean;
}

export interface CreateAdHocJobRequest {
  title: string;
  companyName: string | null;
  rawDescription: string;
  mustHaveSkills?: string[] | null;
  niceToHaveSkills?: string[] | null;
}

export interface UpdateJobRequest {
  title: string;
  companyName: string | null;
  rawDescription: string;
  mustHaveSkills: string[] | null;
  niceToHaveSkills: string[] | null;
  publicSlug?: string | null;
}

export interface UpdateJobStatusRequest {
  status: string;
}

export interface JobSummaryResponse {
  id: string;
  kind: JobPostingKind;
  status: JobPostingStatus;
  title: string;
  companyName: string | null;
  publicSlug: string | null;
  mustHaveCount: ApiNumber;
  niceToHaveCount: ApiNumber;
  contentHash: string;
  createdAt: string;
  updatedAt: string;
}

export interface JobDetailResponse {
  id: string;
  kind: JobPostingKind;
  status: JobPostingStatus;
  title: string;
  companyName: string | null;
  publicSlug: string | null;
  rawDescription: string;
  mustHaveSkills: string[];
  niceToHaveSkills: string[];
  contentHash: string;
  createdAt: string;
  updatedAt: string;
}

export interface PublicJobSummaryResponse {
  id: string;
  publicSlug: string;
  title: string;
  companyName: string | null;
  mustHaveCount: ApiNumber;
  niceToHaveCount: ApiNumber;
  updatedAt: string;
}

export interface PublicJobDetailResponse {
  id: string;
  publicSlug: string;
  title: string;
  companyName: string | null;
  rawDescription: string;
  mustHaveSkills: string[];
  niceToHaveSkills: string[];
  createdAt: string;
  updatedAt: string;
}

export interface AppliedWeights {
  mustHaveWeight: ApiNumber;
  niceToHaveWeight: ApiNumber;
  keywordsWeight: ApiNumber;
}

export interface SkillMatchItem {
  skill: string;
  matched: boolean;
  matchedAs: string | null;
  matchedViaAlias: boolean;
}

export interface DeterministicScoreResult {
  scoringVersion: string;
  deterministicScore: ApiNumber;
  fallbackFinalScore: ApiNumber;
  mustHaveCapApplied: boolean;
  mustHaveCapLimit: ApiNumber | null;
  mustHaveScore: ApiNumber | null;
  niceToHaveScore: ApiNumber | null;
  keywordScore: ApiNumber | null;
  mustHavesTotal: ApiNumber;
  mustHavesMet: ApiNumber;
  allMustHavesMet: boolean;
  niceToHaveTotal: ApiNumber;
  niceToHaveMet: ApiNumber;
  keywordsTotal: ApiNumber;
  keywordsMet: ApiNumber;
  appliedWeights: AppliedWeights;
  keywordExtractionMode: string;
  mustHaveMatches: SkillMatchItem[];
  niceToHaveMatches: SkillMatchItem[];
  keywordMatches: SkillMatchItem[];
}

export interface SemanticSubScores {
  technicalEquivalence: ApiNumber;
  evidenceDepth: ApiNumber;
  roleCoherence: ApiNumber;
  total?: ApiNumber;
}

export interface PossibleMustHaveEquivalence {
  missingSkill: string;
  equivalentInCv: string;
  evidenceQuote: string;
  confidence: string;
}

export interface AchievementRewrite {
  originalExcerpt: string;
  suggestedRewrite: string;
  rationale: string;
}

export interface InterviewQuestionSuggestion {
  question: string;
  gapOrFocus: string;
}

export interface SemanticDetail {
  subScores: SemanticSubScores;
  possibleMustHaveEquivalences: PossibleMustHaveEquivalence[];
  readabilityNotes: string[];
  improvementSuggestions: string[];
  achievementRewrites: AchievementRewrite[];
  executiveSummary: string | null;
  interviewQuestions: InterviewQuestionSuggestion[];
}

export interface DeterministicPreviewRequest {
  cvDocumentId: string;
  jobPostingId: string;
}

export interface DeterministicPreviewResponse {
  cvDocumentId: string;
  jobPostingId: string;
  cvContentHash: string;
  jobContentHash: string;
  result: DeterministicScoreResult;
}

export interface CreateAnalysisRequest {
  cvDocumentId: string;
  jobPostingId: string;
  forceReanalyze?: boolean;
}

export interface AnalysisSummaryResponse {
  id: string;
  audience: AnalysisAudience;
  status: AnalysisStatus;
  failureReason: string | null;
  cvDocumentId: string;
  cvLabel: string;
  jobPostingId: string;
  jobTitle: string;
  deterministicScore: ApiNumber;
  aiScore: ApiNumber | null;
  finalScore: ApiNumber;
  mustHavesMet: ApiNumber;
  mustHavesTotal: ApiNumber;
  allMustHavesMet: boolean;
  scoringVersion: string;
  promptVersion: string;
  modelName: string | null;
  createdAt: string;
}

export interface AnalysisDetailResponse {
  id: string;
  cacheHit: boolean;
  audience: AnalysisAudience;
  status: AnalysisStatus;
  failureReason: string | null;
  cvDocumentId: string;
  cvLabel: string;
  jobPostingId: string;
  jobTitle: string;
  cacheKey: string;
  deterministicScore: ApiNumber;
  aiScore: ApiNumber | null;
  rawCombinedScore: ApiNumber;
  finalScore: ApiNumber;
  mustHaveCapApplied: boolean;
  mustHaveCapLimit: ApiNumber | null;
  mustHaveCapReason: string | null;
  mustHavesMet: ApiNumber;
  mustHavesTotal: ApiNumber;
  allMustHavesMet: boolean;
  scoringVersion: string;
  promptVersion: string;
  modelName: string | null;
  inputTokens: ApiNumber | null;
  outputTokens: ApiNumber | null;
  durationMs: ApiNumber | null;
  deterministicDetail: DeterministicScoreResult;
  semanticDetail: SemanticDetail | null;
  createdAt: string;
}

export interface AnalysisComparisonPoint {
  analysisRunId: string;
  cvDocumentId: string;
  cvLabel: string;
  status: AnalysisStatus;
  deterministicScore: ApiNumber;
  aiScore: ApiNumber | null;
  finalScore: ApiNumber;
  deltaDeterministicScore: ApiNumber | null;
  deltaAiScore: ApiNumber | null;
  deltaFinalScore: ApiNumber | null;
  mustHavesMet: ApiNumber;
  mustHavesTotal: ApiNumber;
  allMustHavesMet: boolean;
  matchedMustHaves: string[];
  missingMustHaves: string[];
  newlyMatchedMustHaves: string[];
  newlyMissingMustHaves: string[];
  createdAt: string;
}

export interface AnalysisComparisonResponse {
  jobPostingId: string;
  jobTitle: string;
  totalRuns: ApiNumber;
  bestAnalysisRunId: string;
  bestFinalScore: ApiNumber;
  latestFinalScore: ApiNumber;
  scoreChangeFromFirst: ApiNumber;
  history: AnalysisComparisonPoint[];
}

export interface CreateApplicationRequest {
  cvDocumentId: string;
  analyzeWithAi?: boolean;
}

export interface BatchCreateApplicationsRequest {
  cvDocumentIds: string[];
  analyzeWithAi?: boolean;
}

export interface BatchApplicationItemResult {
  cvDocumentId: string;
  outcome: string;
  applicationId: string | null;
  analysisRunId: string | null;
  applicationStatus: ApplicationStatus | null;
  analysisStatus: AnalysisStatus | null;
  finalScore: ApiNumber | null;
  cacheHit: boolean | null;
  message: string | null;
}

export interface BatchCreateApplicationsResponse {
  jobPostingId: string;
  totalRequested: ApiNumber;
  createdCount: ApiNumber;
  skippedCount: ApiNumber;
  failedCount: ApiNumber;
  items: BatchApplicationItemResult[];
}

export interface ApplyToPublicJobRequest {
  cvDocumentId: string;
}

export interface CandidateApplicationResponse {
  applicationId: string;
  jobPostingId: string;
  publicSlug: string | null;
  jobTitle: string;
  companyName: string | null;
  cvDocumentId: string;
  cvLabel: string;
  status: ApplicationStatus;
  appliedAt: string;
  updatedAt: string;
}

export interface UpdateApplicationStatusRequest {
  status: string;
}

export interface CreateApplicationNoteRequest {
  body: string;
}

export interface ApplicationNoteResponse {
  id: string;
  authorId: string;
  authorName: string;
  body: string;
  createdAt: string;
}

export interface PipelineApplicationSummaryResponse {
  applicationId: string;
  jobPostingId: string;
  cvDocumentId: string;
  cvLabel: string;
  isExternalUpload: boolean;
  status: ApplicationStatus;
  latestAnalysisRunId: string | null;
  analysisStatus: AnalysisStatus | null;
  failureReason: string | null;
  deterministicScore: ApiNumber | null;
  aiScore: ApiNumber | null;
  finalScore: ApiNumber | null;
  mustHavesMet: ApiNumber | null;
  mustHavesTotal: ApiNumber | null;
  allMustHavesMet: boolean | null;
  executiveSummary: string | null;
  interviewQuestionCount: ApiNumber;
  possibleEquivalenceCount: ApiNumber;
  notesCount: ApiNumber;
  createdAt: string;
  updatedAt: string;
}

export interface PipelineApplicationDetailResponse {
  applicationId: string;
  jobPostingId: string;
  jobTitle: string;
  cvDocumentId: string;
  cvLabel: string;
  isExternalUpload: boolean;
  cvSourceFormat: CvSourceFormat;
  cvPageCount: ApiNumber | null;
  cvExtractedText: string;
  cvFormatWarnings: FormatWarning[];
  status: ApplicationStatus;
  latestAnalysis: AnalysisDetailResponse | null;
  notes: ApplicationNoteResponse[];
  createdAt: string;
  updatedAt: string;
}