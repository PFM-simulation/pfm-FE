import { ApiError, apiRequest, authFetch, createApiErrorFromResponse } from '@/lib/apiClient';
import { encodePathSegment, withQuery } from './http';
import { normalizeInterfaceThicknessState, type InterfaceThicknessState } from './interfaceThickness';

export interface ExperimentQualityReport {
  jobId: string;
  resultId: string | null;
  title: string;
  status: 'waiting' | 'evaluating' | 'completed' | 'failed' | 'skipped';
  message: string | null;
  updatedAt: string;
  analysis: InterfaceThicknessState | null;
  hasGraph: boolean;
  filesPublished?: boolean | null;
}
export interface ExperimentQualityPage {items: ExperimentQualityReport[]; page: number; size: number; total: number}
const path = (formId: string, rowId: string) => `/api/v1/feedback-forms/${encodePathSegment(formId)}/rows/${encodePathSegment(rowId)}/quality-reports`;

/** 구버전 API만 기존 게시 동작을 유지한다. 인증·네트워크 오류는 미지원으로 숨기지 않는다. */
export async function supportsExperimentQuality(signal?: AbortSignal): Promise<boolean> {
  return (await getExperimentCapabilities(signal)).automatic;
}

export async function getExperimentCapabilities(signal?: AbortSignal) {
  try {
    const result = await apiRequest<{sessionLinking: boolean; automaticEvaluation: boolean; executionFileSharing?: boolean}>('/api/v1/experiment-quality/capabilities', {signal, cache: 'no-store'});
    const automatic = result.sessionLinking === true && result.automaticEvaluation === true;
    return {automatic, files: automatic && result.executionFileSharing === true};
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return {automatic: false, files: false};
    throw error;
  }
}

export async function getExperimentQuality(formId: string, rowId: string, page: number, signal: AbortSignal): Promise<ExperimentQualityPage> {
  const result = await apiRequest<ExperimentQualityPage>(withQuery(path(formId, rowId), {page, size: 10}), {signal, cache: 'no-store'});
  return {...result, items: result.items.map(item => ({...item,
    analysis: item.analysis ? normalizeInterfaceThicknessState(item.analysis) : null}))};
}

export async function getExperimentQualityGraph(formId: string, rowId: string, jobId: string, createdAt: string, signal: AbortSignal): Promise<Blob> {
  const response = await authFetch(withQuery(`${path(formId, rowId)}/${encodePathSegment(jobId)}/graph`, {createdAt}), {signal, cache: 'no-store'});
  if (!response.ok) throw await createApiErrorFromResponse(response);
  return response.blob();
}
