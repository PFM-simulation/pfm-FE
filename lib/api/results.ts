import { apiRequest } from '../apiClient';
import {
  downloadBinary,
  encodePathSegment,
  withQuery,
  type BinaryDownload,
} from './http';
import type {
  ResultDetail,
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
  filename: string;
  content: string;
  content_encoding: string;
  media_type: string;
  size_bytes: number;
  piece_files: ResultFieldTimestepPieceFile[];
  total_piece_files: number;
}

export interface GetResultFieldTimestepContentParams {
  includePieces?: boolean;
  priority?: 'high' | 'low' | 'auto';
  signal?: AbortSignal;
}

export type ResultFileDownload = BinaryDownload;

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
): Promise<{ items: ResultSummary[] }> {
  return apiRequest<{ items: ResultSummary[] }>(`/api/v1/simulations/${encodePathSegment(simulationId)}/results`);
}

export function getResult(resultId: string): Promise<ResultDetail> {
  return apiRequest<ResultDetail>(`/api/v1/results/${encodePathSegment(resultId)}`);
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
  } = {},
): Promise<number[]> {
  const normalizedExpectedTotal = (
    expectedTotal !== undefined
    && Number.isFinite(expectedTotal)
  )
    ? Math.max(0, Math.trunc(expectedTotal))
    : null;
  if (normalizedExpectedTotal === 0) return [];

  const existingLabels = Array.isArray(options.existingLabels)
    ? options.existingLabels.filter(label => Number.isFinite(label))
    : [];
  const labels = new Set<number>(existingLabels);
  // Re-read a partially filled last page, but skip pages that are known to be
  // complete. A growing result refresh therefore requests only its new tail.
  let page = Math.floor(existingLabels.length / 100) + 1;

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
    options.onPage?.(Array.from(labels).sort((left, right) => left - right));

    if (
      (normalizedExpectedTotal !== null && labels.size >= normalizedExpectedTotal)
      || response.hasNext !== true
    ) {
      break;
    }

    page += 1;
  }

  return Array.from(labels).sort((left, right) => left - right);
}

function toPublicTimestepPieceFile(
  piece: ResultFieldTimestepPieceFile,
): ResultFieldTimestepPieceFile {
  return {
    file_role: piece.file_role,
    filename: piece.filename,
    content: piece.content,
    content_encoding: piece.content_encoding,
    media_type: piece.media_type,
    size_bytes: piece.size_bytes,
  };
}

function toPublicTimestepContent(
  response: ResultFieldTimestepContentResponse,
): ResultFieldTimestepContentResponse {
  return {
    field: response.field,
    timestep: response.timestep,
    physical_time: response.physical_time,
    filename: response.filename,
    content: response.content,
    content_encoding: response.content_encoding,
    media_type: response.media_type,
    size_bytes: response.size_bytes,
    piece_files: response.piece_files.map(toPublicTimestepPieceFile),
    total_piece_files: response.total_piece_files,
  };
}

export async function getResultFieldTimestepContent(
  resultId: string,
  fieldName: string,
  timestep: number,
  params: GetResultFieldTimestepContentParams = {},
): Promise<ResultFieldTimestepContentResponse> {
  const path = withQuery(
    `/api/v1/results/${encodePathSegment(resultId)}/fields/${encodePathSegment(fieldName)}/timesteps/${timestep}/content`,
    {
      includePieces: params.includePieces,
    },
  );

  const response = await apiRequest<ResultFieldTimestepContentResponse>(path, {
    priority: params.priority,
    signal: params.signal,
  });
  return toPublicTimestepContent(response);
}

export function downloadResultFile(
  resultId: string,
  fileId: string,
  fallbackFilename = fileId,
): Promise<ResultFileDownload> {
  const path = `/api/v1/results/${encodePathSegment(resultId)}/files/${encodePathSegment(fileId)}/download`;
  return downloadBinary(path, fallbackFilename);
}
