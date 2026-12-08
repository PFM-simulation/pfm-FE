import { apiRequest, authFetch, createApiErrorFromResponse } from '../apiClient';
import { getAuthSessionEpoch, subscribeAuthSessionChanged } from '../authSessionEvents';
import { encodePathSegment, type BinaryDownload } from './http';
import { readDownloadBytes } from './downloadTransport';
import { discoverComparisonTimesteps } from './resultComparison';
import { getResultFieldTimestepContentManifest } from './results';
import type { ResultRenderedFrame } from './resultAnalysis';
import type { ResultImportResponse } from './resultImports';
import { selectArchiveLabels } from '@/lib/resultArchiveSelection';

export const RESULT_ARCHIVE_MAX_BYTES = 128 * 1024 * 1024;
export interface ResultArchiveExportRequest {
  assessmentId?: string;
  sessionId: string; fieldName: string; arrayAssociation: 'point' | 'cell'; component: 'scalar' | 'magnitude' | number;
  frames: Array<{ outputTimestep: number; expectedContentVersion: string; expectedPhysicalTime: number | null }>;
  selectionPolicy: 'explicit_output_labels' | 'output_label_coverage_sample';
}
export interface ResultArchiveRestoreRequest { importId: string; sessionId: string; title: string }
export interface ResultArchiveRestoreResponse extends ResultImportResponse { archiveId: string; restoredFrames: number; jobStatus: 'imported' }

/** Discover only bounded metadata, then pin selected versions before the server reads original bytes. */
export async function prepareResultArchive(sessionId: string, frame: ResultRenderedFrame, limit: number, signal: AbortSignal): Promise<ResultArchiveExportRequest> {
  const epoch = getAuthSessionEpoch();
  const check = () => { signal.throwIfAborted(); if (getAuthSessionEpoch() !== epoch) throw new DOMException('Session changed', 'AbortError'); };
  const labels: number[] = [];
  let offset = 0;
  for (;;) {
    check();
    const page = await discoverComparisonTimesteps(frame.resultId, frame.fieldName, offset, signal);
    check();
    if (page.offset !== offset || !Array.isArray(page.items) || page.items.length > 50
      || page.items.some(item => !Number.isSafeInteger(item.timestep) || item.timestep < 0)
      || (page.nextOffset !== null && (!Number.isSafeInteger(page.nextOffset) || page.nextOffset <= offset))) {
      throw new Error('저장 출력 목록을 확인해 주세요.');
    }
    labels.push(...page.items.map(item => item.timestep));
    if (labels.length > 1024) throw new Error('대표 프레임 선택은 저장 출력 1,024개 이하의 결과에서 지원합니다.');
    if (page.nextOffset === null) break;
    if (!page.items.length) throw new Error('저장 출력 목록이 완전하지 않습니다.');
    offset = page.nextOffset;
  }
  const selected = selectArchiveLabels(labels, frame.outputTimestep, limit);
  const frames: ResultArchiveExportRequest['frames'] = [];
  let total = 0;
  for (const label of selected) {
    check();
    const manifest = await getResultFieldTimestepContentManifest(frame.resultId, frame.fieldName, label, { signal, priority: 'high' });
    check();
    total += manifest.totalSizeBytes;
    if (manifest.totalSizeBytes > 32 * 1024 * 1024 || manifest.files.length > 128 || total > RESULT_ARCHIVE_MAX_BYTES - 5 * 1024 * 1024) {
      throw new Error('프레임당 32 MiB·전체 128 MiB 이내가 되도록 대표 프레임 개수를 줄여 주세요.');
    }
    if (label === frame.outputTimestep && (manifest.contentVersion !== frame.contentVersion || manifest.physicalTime !== frame.physicalTime)) {
      throw new Error('현재 출력이 변경되었습니다. 결과를 새로고침한 뒤 보관해 주세요.');
    }
    frames.push({ outputTimestep: label, expectedContentVersion: manifest.contentVersion, expectedPhysicalTime: manifest.physicalTime });
  }
  return { sessionId, fieldName: frame.fieldName, arrayAssociation: frame.arrayAssociation, component: frame.component, frames, selectionPolicy: 'output_label_coverage_sample' };
}

/** Auth/session cancellation and byte limits remain active until the entire ZIP is consumed. */
export async function downloadResultArchive(resultId: string, request: ResultArchiveExportRequest, signal: AbortSignal): Promise<BinaryDownload> {
  const controller = new AbortController();
  const abort = () => controller.abort(signal.reason);
  if (signal.aborted) abort(); else signal.addEventListener('abort', abort, { once: true });
  const unsubscribe = subscribeAuthSessionChanged(() => controller.abort(new DOMException('Session changed', 'AbortError')));
  const timer = setTimeout(() => controller.abort(new DOMException('Archive timed out', 'TimeoutError')), 240_000);
  let response: Response | undefined;
  try {
    controller.signal.throwIfAborted();
    response = await authFetch(`/api/v1/results/${encodePathSegment(resultId)}/archives`, {
      method: 'POST', body: JSON.stringify(request), signal: controller.signal, timeoutMs: 240_000,
    });
    if (!response.ok) {
      const bytes = await readDownloadBytes(response, controller.signal, 16 * 1024);
      throw await createApiErrorFromResponse(new Response(bytes, { status: response.status, headers: response.headers }));
    }
    if (!/^application\/zip(?:;|$)/i.test(response.headers.get('content-type') ?? '')) throw new Error('아카이브 응답 형식을 확인해 주세요.');
    const length = response.headers.get('content-length');
    if (length !== null && (!/^\d+$/.test(length) || !Number.isSafeInteger(Number(length)) || Number(length) <= 0)) throw new Error('아카이브 크기를 확인해 주세요.');
    const bytes = await readDownloadBytes(response, controller.signal, RESULT_ARCHIVE_MAX_BYTES, length === null ? undefined : Number(length));
    if (bytes.length < 22 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) throw new Error('완전한 아카이브 파일인지 확인해 주세요.');
    controller.signal.throwIfAborted();
    return { blob: new Blob([bytes], { type: 'application/zip' }), filename: `pfm_archive_${resultId.replace(/[^a-zA-Z0-9-]/g, '_')}.zip`, contentType: 'application/zip' };
  } finally {
    controller.abort(); clearTimeout(timer); unsubscribe(); signal.removeEventListener('abort', abort);
    if (response?.body && !response.body.locked) await response.body.cancel().catch(() => {});
  }
}

/** Only service-signed archives are restored; source jobs and execution status are never reused. */
export async function restoreResultArchive(request: ResultArchiveRestoreRequest, file: File, signal: AbortSignal): Promise<ResultArchiveRestoreResponse> {
  if (!file.size || file.size > RESULT_ARCHIVE_MAX_BYTES) throw new Error('128 MiB 이하의 아카이브 파일을 선택해 주세요.');
  const body = new FormData(); body.append('manifest', JSON.stringify(request)); body.append('archive', file);
  const result = await apiRequest<ResultArchiveRestoreResponse>('/api/v1/result-archive-imports', { method: 'POST', body, signal, timeoutMs: 240_000 });
  if (result.sourceType !== 'uploaded' || result.jobStatus !== 'imported' || result.resultId !== request.importId
    || !Number.isInteger(result.restoredFrames) || result.restoredFrames < 1 || result.restoredFrames > 16) throw new Error('복원 결과의 연결 정보를 확인해 주세요.');
  return result;
}
