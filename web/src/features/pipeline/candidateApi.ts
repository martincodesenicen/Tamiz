import { apiRequest } from '../../common/api/client';
import type { CandidateApplicationResponse, PagedResponse } from '../../common/api/types';

export function fetchMyApplications(
  page: number,
  pageSize: number,
  signal?: AbortSignal
): Promise<PagedResponse<CandidateApplicationResponse>> {
  return apiRequest<PagedResponse<CandidateApplicationResponse>>('/api/applications/mine', {
    query: { page, pageSize },
    signal,
  });
}