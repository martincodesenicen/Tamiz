import { apiRequest, apiUpload } from '../../common/api/client';
import type {
  CreatePlainTextCvRequest,
  CvDetailResponse,
  CvSummaryResponse,
  PagedResponse,
} from '../../common/api/types';

export function fetchCvs(
  page: number,
  pageSize: number,
  signal?: AbortSignal
): Promise<PagedResponse<CvSummaryResponse>> {
  return apiRequest<PagedResponse<CvSummaryResponse>>('/api/cvs', {
    query: { page, pageSize },
    signal,
  });
}

export function fetchCvById(id: string, signal?: AbortSignal): Promise<CvDetailResponse> {
  return apiRequest<CvDetailResponse>(`/api/cvs/${encodeURIComponent(id)}`, {
    signal,
  });
}

export function uploadCv(params: { file: File; label?: string }): Promise<CvDetailResponse> {
  const formData = new FormData();
  formData.append('file', params.file);
  const trimmedLabel = params.label?.trim() ?? '';
  if (trimmedLabel) {
    formData.append('label', trimmedLabel);
  }
  return apiUpload<CvDetailResponse>('/api/cvs/upload', formData);
}

export function createPlainTextCv(
  payload: CreatePlainTextCvRequest
): Promise<CvDetailResponse> {
  return apiRequest<CvDetailResponse>('/api/cvs/text', {
    method: 'POST',
    body: payload,
  });
}

export function deleteCv(id: string): Promise<void> {
  return apiRequest<void>(`/api/cvs/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}