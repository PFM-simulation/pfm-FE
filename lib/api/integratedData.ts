import type { DownloadChunkWriter } from '../downloads/chunks';
import { ApiError } from '../apiClient';
import { encodePathSegment, getFilenameFromContentDisposition, withQuery, type BinaryDownload } from './http';
import { DOWNLOAD_MAX_BYTES, downloadContractError, downloadSizeError, readDownloadBytes, copyDownloadBytes, withDownloadResponse } from './downloadTransport';

/** PFM public DTO. Solver steps are independent of VTK output labels. */
export interface IntegratedDataTimestepPage {
  jobId: string;
  filename: 'integrated_data.csv';
  snapshotId: string;
  snapshotExpiresAt: string;
  timestepColumn: { name: 'NNNN'; valueType: 'integer'; meaning: 'solver-step' };
  vtkTimestepRelation: 'same-label' | 'different-label' | 'unverified';
  totalTimesteps: number;
  minTimestep: number | null;
  maxTimestep: number | null;
  timesteps: number[];
  nextCursor: string | null;
}
export interface IntegratedDataPageQuery { limit?: number; snapshotId?: string; cursor?: string }
export type IntegratedDataDownloadQuery =
  | { snapshotId?: string; fromTimestep?: never; toTimestep?: never; timestepInterval?: never }
  | { snapshotId: string; fromTimestep: number; toTimestep: number; timestepInterval?: number };
export interface IntegratedDataDownload extends BinaryDownload { snapshotId: string }

const tokenPattern = /^[!-~]{1,1024}$/;
const isStep = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 2147483647;
const isToken = (value: unknown): value is string => typeof value === 'string' && tokenPattern.test(value);
const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const invalidQuery = () => new ApiError(422, { error: { code: 'VALIDATION_ERROR', message: '다운로드 범위와 목록을 확인해 주세요.' } });

/** Rejects incomplete, mixed-snapshot or internally inconsistent catalog responses. */
export function validateIntegratedDataPage(value: unknown, jobId: string, query: IntegratedDataPageQuery): IntegratedDataTimestepPage {
  if (!isRecord(value)) throw downloadContractError();
  const { timestepColumn: column, timesteps, totalTimesteps: total, minTimestep: min, maxTimestep: max } = value;
  if (value.jobId !== jobId || value.filename !== 'integrated_data.csv' || !isToken(value.snapshotId)
    || (query.snapshotId !== undefined && value.snapshotId !== query.snapshotId)
    || typeof value.snapshotExpiresAt !== 'string' || !/(Z|[+-]\d{2}:\d{2})$/.test(value.snapshotExpiresAt)
    || !Number.isFinite(Date.parse(value.snapshotExpiresAt))
    || !isRecord(column) || column.name !== 'NNNN' || column.valueType !== 'integer' || column.meaning !== 'solver-step'
    || !['same-label', 'different-label', 'unverified'].includes(String(value.vtkTimestepRelation))
    || typeof total !== 'number' || !Number.isSafeInteger(total) || total < 0
    || !Array.isArray(timesteps) || timesteps.length > (query.limit ?? 500)
    || timesteps.some((step, index) => !isStep(step) || (index > 0 && step <= timesteps[index - 1]))
    || (value.nextCursor !== null && !isToken(value.nextCursor))) throw downloadContractError();
  if (total === 0) {
    if (min !== null || max !== null || timesteps.length || value.nextCursor !== null) throw downloadContractError();
  } else if (!isStep(min) || !isStep(max) || min > max || total > max - min + 1 || !timesteps.length || timesteps.length > total
    || timesteps.some(step => step < min || step > max)
    || (!query.cursor && timesteps[0] !== min)
    || (value.nextCursor === null && timesteps.at(-1) !== max)) throw downloadContractError();
  return value as unknown as IntegratedDataTimestepPage;
}

export async function getIntegratedDataTimesteps(jobId: string, query: IntegratedDataPageQuery, signal: AbortSignal): Promise<IntegratedDataTimestepPage> {
  if (!jobId || (query.limit !== undefined && (!Number.isInteger(query.limit) || query.limit < 1 || query.limit > 1000))
    || (query.snapshotId !== undefined && !isToken(query.snapshotId))
    || (query.cursor !== undefined && (!isToken(query.cursor) || !query.snapshotId))) throw invalidQuery();
  return withDownloadResponse(withQuery(`/api/v1/jobs/${encodePathSegment(jobId)}/integrated-data/timesteps`, query), signal, async (response, bodySignal) => {
    if (response.status !== 200 || !/^application\/json(?:;|$)/i.test(response.headers.get('content-type') ?? '')) throw downloadContractError();
    const bytes = await readDownloadBytes(response, bodySignal, 256 * 1024);
    let value: unknown;
    try { value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); } catch { throw downloadContractError(); }
    return validateIntegratedDataPage(value, jobId, query);
  });
}

/** Full and range requests share authentication; range failures never fall back to full downloads. */
async function consumeIntegratedData<T>(
  jobId: string, query: IntegratedDataDownloadQuery, signal: AbortSignal, maxBytes: number,
  consume: (response: Response, signal: AbortSignal, expectedBytes?: number) => Promise<T>,
): Promise<{ data: T; filename: string; contentType: string; snapshotId: string }> {
  const range = query.fromTimestep !== undefined || query.toTimestep !== undefined;
  const interval = query.timestepInterval;
  if (interval !== undefined && (typeof interval !== 'number' || !Number.isSafeInteger(interval)
    || interval < 1 || interval > 2147483647 || !range || !query.snapshotId)) throw invalidQuery();
  if (!jobId || !Number.isSafeInteger(maxBytes) || maxBytes <= 0 || maxBytes > DOWNLOAD_MAX_BYTES || (query.snapshotId !== undefined && !isToken(query.snapshotId))
    || (range && (!isStep(query.fromTimestep) || !isStep(query.toTimestep) || query.fromTimestep > query.toTimestep || !query.snapshotId))) throw invalidQuery();
  const suffix = interval !== undefined && interval > 1 ? `_interval_${interval}` : '';
  const filename = range ? `integrated_data_${query.fromTimestep}_${query.toTimestep}${suffix}.csv` : 'integrated_data.csv';
  return withDownloadResponse(withQuery(`/api/v1/jobs/${encodePathSegment(jobId)}/integrated-data/download`, query), signal, async (response, bodySignal) => {
    const snapshotId = response.headers.get('X-Integrated-Data-Snapshot');
    const length = response.headers.get('content-length');
    const encoding = response.headers.get('content-encoding')?.trim().toLowerCase();
    const contentType = response.headers.get('content-type') ?? '';
    if (response.status !== 200 || !/^text\/csv(?:;|$)/i.test(contentType)
      || !isToken(snapshotId) || (query.snapshotId && snapshotId !== query.snapshotId)
      || getFilenameFromContentDisposition(response.headers.get('content-disposition')) !== filename) throw downloadContractError();

    // 브라우저는 압축을 해제하므로 압축된 전송 길이를 CSV 원본 길이와 비교하지 않는다.
    let expectedBytes: number | undefined;
    if ((!encoding || encoding === 'identity') && length !== null) {
      if (!/^[0-9]+$/.test(length) || !Number.isSafeInteger(Number(length)) || Number(length) <= 0) throw downloadContractError();
      expectedBytes = Number(length);
    }
    const data = await consume(response, bodySignal, expectedBytes);
    return { data, filename, contentType, snapshotId };
  });
}

export async function downloadIntegratedData(jobId: string, query: IntegratedDataDownloadQuery, signal: AbortSignal, onProgress?: (bytes: number) => void, maxBytes = DOWNLOAD_MAX_BYTES): Promise<IntegratedDataDownload> {
  const { data, ...metadata } = await consumeIntegratedData(jobId, query, signal, maxBytes, async (response, bodySignal, expectedBytes) => {
    const bytes = await readDownloadBytes(response, bodySignal, maxBytes, expectedBytes, onProgress, () => downloadSizeError(maxBytes));
    if (!bytes.byteLength) throw downloadContractError();
    return bytes;
  });
  return { ...metadata, blob: new Blob([data], { type: metadata.contentType }) };
}

/** Preserve snapshot/header/length/auth checks while copying directly to the selected file. */
export async function streamIntegratedData(jobId: string, query: IntegratedDataDownloadQuery, signal: AbortSignal, write: DownloadChunkWriter, onProgress?: (bytes: number) => void): Promise<void> {
  await consumeIntegratedData(jobId, query, signal, DOWNLOAD_MAX_BYTES, async (response, bodySignal, expectedBytes) => {
    const size = await copyDownloadBytes(response, bodySignal, DOWNLOAD_MAX_BYTES, write, expectedBytes, onProgress);
    if (!size) throw downloadContractError();
  });
}
