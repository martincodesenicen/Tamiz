import { apiRequest } from '../../common/api/client';
import type {
  ApplyToPublicJobRequest,
  CandidateApplicationResponse,
  CvSummaryResponse,
  PagedResponse,
  PublicJobDetailResponse,
  PublicJobSummaryResponse,
} from '../../common/api/types';

export function fetchPublicJobs(
  page: number,
  pageSize: number,
  signal?: AbortSignal
): Promise<PagedResponse<PublicJobSummaryResponse>> {
  return apiRequest<PagedResponse<PublicJobSummaryResponse>>('/api/jobs/public', {
    query: { page, pageSize },
    skipAuth: true,
    signal,
  });
}

export function fetchPublicJobBySlug(
  slug: string,
  signal?: AbortSignal
): Promise<PublicJobDetailResponse> {
  return apiRequest<PublicJobDetailResponse>(
    `/api/jobs/public/${encodeURIComponent(slug)}`,
    {
      skipAuth: true,
      signal,
    }
  );
}

export function fetchCandidateCvs(
  page: number,
  pageSize: number,
  signal?: AbortSignal
): Promise<PagedResponse<CvSummaryResponse>> {
  return apiRequest<PagedResponse<CvSummaryResponse>>('/api/cvs', {
    query: { page, pageSize },
    signal,
  });
}

export function applyToPublicJob(
  slug: string,
  payload: ApplyToPublicJobRequest
): Promise<CandidateApplicationResponse> {
  return apiRequest<CandidateApplicationResponse>(
    `/api/jobs/public/${encodeURIComponent(slug)}/apply`,
    {
      method: 'POST',
      body: payload,
    }
  );
}