import { apiRequest, authFetch } from '@/lib/apiClient';
import type { ViewerWorkspaceSelection } from './workbenchState';

/** NAS 실험 게시판의 공개 전송 계약이다. 인증 계정은 요청 본문에 넣지 않는다. */
export interface ExperimentSaveRequest {
  saveId: string;
  title: string;
  selection: ViewerWorkspaceSelection;
  screenshotPng: string;
  presentation: Record<string, unknown>;
}
export interface SavedExperiment {
  saveId: string;
  title: string;
  authorName: string;
  status: 'queued' | 'saving' | 'completed' | 'failed';
  resultId: string;
  jobId: string;
  simulationId: string;
  createdAt: string;
  updatedAt: string;
  completedFrames: number;
  totalFrames: number;
  savedBytes: number;
  canRetry: boolean;
  errorMessage: string | null;
  source?: { execution?: { inputSnapshot?: { source: string; metadata: Record<string, string | null>; parameters: Record<string, string | null>; ambiguousInputNames: string[] } } } | null;
  viewer?: { selection: ViewerWorkspaceSelection; presentation: Record<string, unknown> } | null;
  files?: { name: string; size: number; sha256: string }[] | null;
}
export interface ExperimentPage { items: SavedExperiment[]; page: number; size: number; total: number }
const root = '/api/v1/experiment-saves';
const path = (id: string) => `${root}/${encodeURIComponent(id)}`;

export function saveExperiment(body: ExperimentSaveRequest, signal?: AbortSignal): Promise<SavedExperiment> {
  return apiRequest(root, { method: 'POST', body: JSON.stringify(body), signal, timeoutMs: 60_000 });
}
export function listExperiments(page = 1, signal?: AbortSignal): Promise<ExperimentPage> {
  return apiRequest(`${root}?page=${page}&size=20`, { signal });
}
export function getExperiment(id: string, signal?: AbortSignal): Promise<SavedExperiment> {
  return apiRequest(path(id), { signal });
}
export function retryExperiment(id: string, signal?: AbortSignal): Promise<SavedExperiment> {
  return apiRequest(`${path(id)}/retry`, { method: 'POST', signal, timeoutMs: 60_000 });
}
export async function getExperimentScreenshot(id: string, signal?: AbortSignal): Promise<Blob> {
  const response = await authFetch(`${path(id)}/screenshot`, { signal, timeoutMs: 30_000 });
  if (!response.ok) throw new Error('저장된 화면을 불러오지 못했습니다.');
  return response.blob();
}
/** 인증 후 받은 2분짜리 파일 권한을 URL과 브라우저 저장소에 남기지 않는다. */
export async function prepareExperimentDownload(id: string, signal?: AbortSignal): Promise<{ action: string; token: string }> {
  const result = await apiRequest<{ token: string }>(`${path(id)}/download-ticket`, { method: 'POST', signal });
  return { action: `${path(id)}/download`, token: result.token };
}
