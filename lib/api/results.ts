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
 * 최신 Lab Server 계약은 사용 가능한 timestep 총 개수(`total_timesteps`)만 노출한다.
 * 클라이언트는 실제 timestep 값 목록을 받지 않고 `0..total_timesteps-1` 범위의
 * timestep index 를 직접 구성해 timestep content 호출의 path 파라미터로 사용한다.
 */
export interface ResultFieldTimestepsResponse {
  total_timesteps: number;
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
  user_uuid: string;
  simulation_id: string;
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
 * direct VTK viewer 용 timestep 총 개수를 조회한다.
 * 응답은 `total_timesteps` 단일 필드이며, 호출자가 `0..total_timesteps-1`
 * timestep index 목록을 구성한다.
 */
export function listResultFieldTimesteps(
  resultId: string,
  fieldName: string,
): Promise<ResultFieldTimestepsResponse> {
  return apiRequest<ResultFieldTimestepsResponse>(
    `/api/v1/results/${encodePathSegment(resultId)}/fields/${encodePathSegment(fieldName)}/timesteps`,
  );
}

export function getResultFieldTimestepContent(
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

  return apiRequest<ResultFieldTimestepContentResponse>(path, {
    signal: params.signal,
  });
}

export function downloadResultFile(
  resultId: string,
  fileId: string,
  fallbackFilename = fileId,
): Promise<ResultFileDownload> {
  const path = `/api/v1/results/${encodePathSegment(resultId)}/files/${encodePathSegment(fileId)}/download`;
  return downloadBinary(path, fallbackFilename);
}
