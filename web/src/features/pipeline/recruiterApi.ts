import { apiRequest } from '../../common/api/client';
import type {
  AnalysisDetailResponse,
  ApplicationNoteResponse,
  ApplicationStatus,
  BatchCreateApplicationsRequest,
  BatchCreateApplicationsResponse,
  CreateApplicationNoteRequest,
  CreateApplicationRequest,
  PagedResponse,
  PipelineApplicationDetailResponse,
  PipelineApplicationSummaryResponse,
  UpdateApplicationStatusRequest,
} from '../../common/api/types';

export interface FetchJobApplicationsParams {
  jobId: string;
  minScore?: number;
  status?: ApplicationStatus;
  onlyMustHavesMet?: boolean;
  sortBy?: 'score';
  sortDir?: 'asc' | 'desc';
  page: number;
  pageSize: number;
  signal?: AbortSignal;
}

export function fetchJobApplications(
  params: FetchJobApplicationsParams
): Promise<PagedResponse<PipelineApplicationSummaryResponse>> {
  return apiRequest<PagedResponse<PipelineApplicationSummaryResponse>>(
    `/api/jobs/${encodeURIComponent(params.jobId)}/applications`,
    {
      query: {
        minScore: params.minScore,
        status: params.status,
        onlyMustHavesMet: params.onlyMustHavesMet,
        sortBy: params.sortBy ?? 'score',
        sortDir: params.sortDir ?? 'desc',
        page: params.page,
        pageSize: params.pageSize,
      },
      signal: params.signal,
    }
  );
}

export function createApplication(
  jobId: string,
  payload: CreateApplicationRequest
): Promise<PipelineApplicationDetailResponse> {
  return apiRequest<PipelineApplicationDetailResponse>(
    `/api/jobs/${encodeURIComponent(jobId)}/applications`,
    {
      method: 'POST',
      body: payload,
    }
  );
}

export function batchCreateApplications(
  jobId: string,
  payload: BatchCreateApplicationsRequest
): Promise<BatchCreateApplicationsResponse> {
  return apiRequest<BatchCreateApplicationsResponse>(
    `/api/jobs/${encodeURIComponent(jobId)}/applications/batch`,
    {
      method: 'POST',
      body: payload,
    }
  );
}

export function fetchApplicationById(
  applicationId: string,
  signal?: AbortSignal
): Promise<PipelineApplicationDetailResponse> {
  return apiRequest<PipelineApplicationDetailResponse>(
    `/api/applications/${encodeURIComponent(applicationId)}`,
    {
      signal,
    }
  );
}

export function deleteApplication(applicationId: string): Promise<void> {
  return apiRequest<void>(`/api/applications/${encodeURIComponent(applicationId)}`, {
    method: 'DELETE',
  });
}

export function analyzeApplication(
  applicationId: string,
  forceReanalyze = false
): Promise<AnalysisDetailResponse> {
  return apiRequest<AnalysisDetailResponse>(
    `/api/applications/${encodeURIComponent(applicationId)}/analyze`,
    {
      method: 'POST',
      query: { forceReanalyze },
    }
  );
}

export function updateApplicationStatus(
  applicationId: string,
  payload: UpdateApplicationStatusRequest
): Promise<PipelineApplicationSummaryResponse> {
  return apiRequest<PipelineApplicationSummaryResponse>(
    `/api/applications/${encodeURIComponent(applicationId)}/status`,
    {
      method: 'PATCH',
      body: payload,
    }
  );
}

export function fetchApplicationNotes(
  applicationId: string,
  page: number,
  pageSize: number,
  signal?: AbortSignal
): Promise<PagedResponse<ApplicationNoteResponse>> {
  return apiRequest<PagedResponse<ApplicationNoteResponse>>(
    `/api/applications/${encodeURIComponent(applicationId)}/notes`,
    {
      query: { page, pageSize },
      signal,
    }
  );
}

export function createApplicationNote(
  applicationId: string,
  payload: CreateApplicationNoteRequest
): Promise<ApplicationNoteResponse> {
  return apiRequest<ApplicationNoteResponse>(
    `/api/applications/${encodeURIComponent(applicationId)}/notes`,
    {
      method: 'POST',
      body: payload,
    }
  );
}

export function deleteApplicationNote(
  applicationId: string,
  noteId: string
): Promise<void> {
  return apiRequest<void>(
    `/api/applications/${encodeURIComponent(applicationId)}/notes/${encodeURIComponent(noteId)}`,
    {
      method: 'DELETE',
    }
  );
}