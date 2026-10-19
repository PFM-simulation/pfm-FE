import { apiRequest, type ApiRequestOptions } from '../apiClient';
import { getVisualizationTransferGzip } from './visualizationTransferSettings';
import {
  encodePathSegment,
  withQuery,
} from './http';
import {
  loadChunkedVisualizationContent,
  normalizeVisualizationContentManifest,
  type VisualizationContentManifest,
} from './visualizationContentChunks';
import { requestVisualizationManifest } from './visualizationManifestRequests';
import { withVisualizationContentRetry, type VisualizationRetryBudget } from './visualizationContentRetry';
import type {
  ResultDetail,
  ResultFieldFile,
  ResultFieldFilesResponse,
  ResultFieldsResponse,
  ResultSummary,
} from './sharedTypes';

export type {
  ResultDetail,
  ResultFieldFile,
  ResultFieldFilesResponse,
  ResultFieldsResponse,
  ResultFieldSummary,
  ResultFileSummary,
  ResultFileType,
  ResultStatus,
  ResultSummary,
} from './sharedTypes';

export interface ListResultFieldFilesParams {
  page?: number;
  size?: number;
  timestep?: number;
  fromTimestep?: number;
  toTimestep?: number;
  refresh?: boolean;
}

export type ResultReadRequestOptions = Partial<Pick<ApiRequestOptions, 'signal' | 'timeoutMs'>> & {
  /** false reads the authorized stored snapshot without a Lab synchronization. */
  sync?: boolean;
};

/**
 * direct VTK timesteps metadata 응답.
 *
 * 계약상 `total_timesteps` 단일 필드만 존재하며 이는 개수일 뿐 output label
 * 목록이 아니다. 실제 label은 field files 응답의 `items[].timestep`에서
 * 별도로 수집한다 (0..total-1 로 합성하면 안 된다).
 */
export interface ResultFieldTimestepsResponse {
  total_timesteps: number;
}

export interface ResultFieldTimestepCatalog extends ResultFieldTimestepsResponse {
  timesteps: number[];
  /** Frontend-only fingerprints from a complete files traversal, not a server revision. */
  fileFingerprints?: Record<number, string>;
}

export interface ResultFieldTimestepPieceFile {
  file_role: string;
  filename: string;
  content: string;
  content_encoding: string;
  media_type: string;
  size_bytes: number;
}

export interface ResultFieldTimestepContentResponse {
  field: string;
  timestep: number;
  physical_time: number | null;
  /** Version of the exact bytes decoded below; older browser cache entries may lack it. */
  content_version?: string;
  physical_time_unit?: 's' | 'ms' | 'us' | 'ns' | null;
  filename: string;
  content: string;
  content_encoding: string;
  media_type: string;
  size_bytes: number;
  piece_files: ResultFieldTimestepPieceFile[];
  total_piece_files: number;
}

export interface GetResultFieldTimestepContentParams {
  /** @deprecated The manifest/chunk contract always returns the full PVTR/VTR file set. */
  includePieces?: boolean;
  retryBudget?: VisualizationRetryBudget;
  priority?: 'high' | 'low' | 'auto';
  signal?: AbortSignal;
}

export interface ResultFieldTimestepContentManifest extends VisualizationContentManifest {
  field: string;
  timestep: number;
  physicalTime: number | null;
  physicalTimeUnit?: 's' | 'ms' | 'us' | 'ns' | null;
}

function buildResultFieldFilesQuery(params: ListResultFieldFilesParams) {
  if (params.timestep !== undefined && params.timestep !== null) {
    return {
      page: params.page,
      size: params.size,
      timestep: params.timestep,
      refresh: params.refresh,
    };
  }

  return params;
}

export function listSimulationResults(
  simulationId: string,
  requestOptions: ResultReadRequestOptions = {},
): Promise<{ items: ResultSummary[] }> {
  const { sync, ...transportOptions } = requestOptions;
  return apiRequest<{ items: ResultSummary[] }>(
    withQuery(`/api/v1/simulations/${encodePathSegment(simulationId)}/results`, { sync }),
    transportOptions,
  );
}

export function getResult(
  resultId: string,
  requestOptions: ResultReadRequestOptions = {},
): Promise<ResultDetail> {
  const { sync, ...transportOptions } = requestOptions;
  return apiRequest<ResultDetail>(
    withQuery(`/api/v1/results/${encodePathSegment(resultId)}`, { sync }),
    transportOptions,
  );
}

export function listResultFields(
  resultId: string,
): Promise<ResultFieldsResponse> {
  return apiRequest<ResultFieldsResponse>(`/api/v1/results/${encodePathSegment(resultId)}/fields`);
}

export function listResultFieldFiles(
  resultId: string,
  fieldName: string,
  params: ListResultFieldFilesParams = {},
): Promise<ResultFieldFilesResponse> {
  return apiRequest<ResultFieldFilesResponse>(
    withQuery(
      `/api/v1/results/${encodePathSegment(resultId)}/fields/${encodePathSegment(fieldName)}/files`,
      buildResultFieldFilesQuery(params),
    ),
  );
}

/**
 * direct VTK viewer 용 timestep 총 개수를 조회한다. 실제 output label은 이
 * 응답으로 생성하지 않고 `listResultFieldTimestepLabels`로 조회한다.
 */
export function listResultFieldTimesteps(
  resultId: string,
  fieldName: string,
): Promise<ResultFieldTimestepsResponse> {
  return apiRequest<ResultFieldTimestepsResponse>(
    `/api/v1/results/${encodePathSegment(resultId)}/fields/${encodePathSegment(fieldName)}/timesteps`,
  );
}

/**
 * Field files catalog를 끝까지 순회해 실제 Lab output timestep label을 수집한다.
 * `expectedTotal`은 timesteps metadata와 동일한 개수를 모두 찾은 경우 불필요한
 * 후속 page 요청을 줄이는 데만 사용하며 label 생성에는 사용하지 않는다.
 */
export async function listResultFieldTimestepLabels(
  resultId: string,
  fieldName: string,
  expectedTotal?: number,
  options: {
    existingLabels?: number[];
    onPage?: (labels: number[]) => void;
    onCompleteFiles?: (files: ResultFieldFile[]) => void;
  } = {},
): Promise<number[]> {
  const normalizedExpectedTotal = (
    expectedTotal !== undefined
    && Number.isFinite(expectedTotal)
  )
    ? Math.max(0, Math.trunc(expectedTotal))
    : null;
  // A stale zero count must not suppress explicit complete-catalog discovery.
  if (normalizedExpectedTotal === 0 && !options.onCompleteFiles) return [];

  const existingLabels = Array.isArray(options.existingLabels)
    ? options.existingLabels.filter(label => Number.isFinite(label))
    : [];
  const labels = new Set<number>(existingLabels);
  // A field may have multiple files for one timestep, so label count cannot be
  // converted into a files-page offset. Re-read from page 1 when a cached
  // catalog is incomplete; the Set still avoids duplicate labels.
  let page = 1;
  const files: ResultFieldFile[] = [];

  while (true) {
    const response = await listResultFieldFiles(resultId, fieldName, {
      page,
      size: 100,
      refresh: false,
    });

    response.items.forEach(item => {
      if (item.timestep !== null && Number.isFinite(item.timestep)) {
        labels.add(item.timestep);
      }
    });
    if (options.onCompleteFiles) files.push(...response.items);
    options.onPage?.(Array.from(labels).sort((left, right) => left - right));

    if (
      (!options.onCompleteFiles && normalizedExpectedTotal !== null && labels.size >= normalizedExpectedTotal)
      || response.hasNext !== true
    ) {
      break;
    }

    page += 1;
  }

  options.onCompleteFiles?.(files);
  return Array.from(labels).sort((left, right) => left - right);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function buildResultFieldTimestepContentPath(
  resultId: string,
  fieldName: string,
  timestep: number,
) {
  return `/api/v1/results/${encodePathSegment(resultId)}/fields/${encodePathSegment(fieldName)}/timesteps/${timestep}/content`;
}

function normalizeResultFieldTimestepContentManifest(
  payload: unknown,
  expectedField: string,
  expectedTimestep: number,
): ResultFieldTimestepContentManifest {
  if (!isRecord(payload)) {
    throw new Error('시각화 content manifest 응답 형식이 올바르지 않습니다.');
  }

  const physicalTime = payload.physical_time;
  if (
    payload.field !== expectedField
    || payload.timestep !== expectedTimestep
    || (
      physicalTime !== null
      && (typeof physicalTime !== 'number' || !Number.isFinite(physicalTime))
    )
  ) {
    throw new Error('시각화 content manifest 응답 형식이 올바르지 않습니다.');
  }

  return {
    field: expectedField,
    timestep: expectedTimestep,
    physicalTime: physicalTime as number | null,
    physicalTimeUnit: ['s', 'ms', 'us', 'ns'].includes(payload.physical_time_unit as string)
      ? payload.physical_time_unit as 's' | 'ms' | 'us' | 'ns' : null,
    ...normalizeVisualizationContentManifest(payload, 'snake_case'),
  };
}

export async function getResultFieldTimestepContentManifest(
  resultId: string,
  fieldName: string,
  timestep: number,
  params: Pick<GetResultFieldTimestepContentParams, 'priority' | 'signal' | 'retryBudget'> = {},
): Promise<ResultFieldTimestepContentManifest> {
  const path = buildResultFieldTimestepContentPath(resultId, fieldName, timestep);
  const retryBudget: VisualizationRetryBudget = params.retryBudget ?? { used: params.priority === 'low' ? 2 : 0 };
  retryBudget.resourceKey ??= path;
  const payload = await withVisualizationContentRetry(
    requestSignal => requestVisualizationManifest(path, {
      priority: params.priority,
      signal: requestSignal,
    }),
    params.signal,
    retryBudget,
  );

  return normalizeResultFieldTimestepContentManifest(payload, fieldName, timestep);
}

export async function getResultFieldTimestepContent(
  resultId: string,
  fieldName: string,
  timestep: number,
  params: GetResultFieldTimestepContentParams = {},
): Promise<ResultFieldTimestepContentResponse> {
  params = { ...params, retryBudget: params.retryBudget ?? { used: params.priority === 'low' ? 2 : 0 } };
  const contentPath = buildResultFieldTimestepContentPath(resultId, fieldName, timestep);
  const gzip = getVisualizationTransferGzip();
  const loaded = await loadChunkedVisualizationContent({
    loadManifest: signal => getResultFieldTimestepContentManifest(
      resultId,
      fieldName,
      timestep,
      { ...params, signal },
    ),
    buildChunkPath: (manifest, chunkNumber) => withQuery(
      `${contentPath}/${chunkNumber}`,
      { content_version: manifest.contentVersion, gzip },
    ),
    priority: params.priority,
    signal: params.signal,
    retryBudget: params.retryBudget,
  });

  return {
    field: fieldName,
    timestep,
    physical_time: loaded.manifest.physicalTime,
    content_version: loaded.manifest.contentVersion,
    physical_time_unit: loaded.manifest.physicalTimeUnit ?? null,
    filename: loaded.rootFile.filename,
    content: loaded.rootFile.content,
    content_encoding: loaded.rootFile.contentEncoding,
    media_type: loaded.rootFile.mediaType,
    size_bytes: loaded.rootFile.sizeBytes,
    piece_files: loaded.pieceFiles.map(piece => ({
      file_role: piece.fileRole,
      filename: piece.filename,
      content: piece.content,
      content_encoding: piece.contentEncoding,
      media_type: piece.mediaType,
      size_bytes: piece.sizeBytes,
    })),
    total_piece_files: loaded.pieceFiles.length,
  };
}
