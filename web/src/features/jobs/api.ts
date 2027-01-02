import { apiRequest } from '../../common/api/client';
import type {
  CreateAdHocJobRequest,
  CreateVacancyRequest,
  JobDetailResponse,
  JobPostingKind,
  JobPostingStatus,
  JobSummaryResponse,
  PagedResponse,
  UpdateJobRequest,
  UpdateJobStatusRequest,
} from '../../common/api/types';

export interface FetchJobsParams {
  page: number;
  pageSize: number;
  kind?: JobPostingKind;
  status?: JobPostingStatus;
  signal?: AbortSignal;
}

export function fetchJobs(params: FetchJobsParams): Promise<PagedResponse<JobSummaryResponse>> {
  return apiRequest<PagedResponse<JobSummaryResponse>>('/api/jobs', {
    query: {
      page: params.page,
      pageSize: params.pageSize,
      kind: params.kind,
      status: params.status,
    },
    signal: params.signal,
  });
}

export function fetchJobById(id: string, signal?: AbortSignal): Promise<JobDetailResponse> {
  return apiRequest<JobDetailResponse>(`/api/jobs/${encodeURIComponent(id)}`, {
    signal,
  });
}

export function createVacancy(payload: CreateVacancyRequest): Promise<JobDetailResponse> {
  return apiRequest<JobDetailResponse>('/api/jobs/vacancies', {
    method: 'POST',
    body: payload,
  });
}

export function createAdHocJob(payload: CreateAdHocJobRequest): Promise<JobDetailResponse> {
  return apiRequest<JobDetailResponse>('/api/jobs/ad-hoc', {
    method: 'POST',
    body: payload,
  });
}

export function updateJob(id: string, payload: UpdateJobRequest): Promise<JobDetailResponse> {
  return apiRequest<JobDetailResponse>(`/api/jobs/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: payload,
  });
}

export function updateJobStatus(
  id: string,
  payload: UpdateJobStatusRequest
): Promise<JobDetailResponse> {
  return apiRequest<JobDetailResponse>(`/api/jobs/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    body: payload,
  });
}

export function deleteJob(id: string): Promise<void> {
  return apiRequest<void>(`/api/jobs/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}