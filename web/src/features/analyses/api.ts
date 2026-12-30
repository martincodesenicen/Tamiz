import { apiRequest } from '../../common/api/client';
import type {
  AnalysisComparisonResponse,
  AnalysisDetailResponse,
  AnalysisStatus,
  AnalysisSummaryResponse,
  CreateAnalysisRequest,
  DeterministicPreviewRequest,
  DeterministicPreviewResponse,
  PagedResponse,
} from '../../common/api/types';

export interface FetchAnalysesParams {
  page: number;
  pageSize: number;
  jobPostingId?: string;
  cvDocumentId?: string;
  status?: AnalysisStatus;
  signal?: AbortSignal;
}

export function fetchAnalyses(
  params: FetchAnalysesParams
): Promise<PagedResponse<AnalysisSummaryResponse>> {
  return apiRequest<PagedResponse<AnalysisSummaryResponse>>('/api/analyses', {
    query: {
      page: params.page,
      pageSize: params.pageSize,
      jobPostingId: params.jobPostingId,
      cvDocumentId: params.cvDocumentId,
      status: params.status,
    },
    signal: params.signal,
  });
}

export function fetchAnalysisById(
  id: string,
  signal?: AbortSignal
): Promise<AnalysisDetailResponse> {
  return apiRequest<AnalysisDetailResponse>(`/api/analyses/${encodeURIComponent(id)}`, {
    signal,
  });
}

export function previewDeterministicAnalysis(
  payload: DeterministicPreviewRequest
): Promise<DeterministicPreviewResponse> {
  return apiRequest<DeterministicPreviewResponse>('/api/analyses/deterministic-preview', {
    method: 'POST',
    body: payload,
  });
}

export function createAnalysis(
  payload: CreateAnalysisRequest
): Promise<AnalysisDetailResponse> {
  return apiRequest<AnalysisDetailResponse>('/api/analyses', {
    method: 'POST',
    body: payload,
  });
}

export function retrySemanticAnalysis(id: string): Promise<AnalysisDetailResponse> {
  return apiRequest<AnalysisDetailResponse>(
    `/api/analyses/${encodeURIComponent(id)}/retry-semantic`,
    {
      method: 'POST',
    }
  );
}

export function compareAnalyses(
  jobPostingId: string,
  signal?: AbortSignal
): Promise<AnalysisComparisonResponse> {
  return apiRequest<AnalysisComparisonResponse>('/api/analyses/compare', {
    query: { jobPostingId },
    signal,
  });
}