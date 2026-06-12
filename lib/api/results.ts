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

export function downloadResultFile(
  resultId: string,
  fileId: string,
  fallbackFilename = fileId,
): Promise<ResultFileDownload> {
  const path = `/api/v1/results/${encodePathSegment(resultId)}/files/${encodePathSegment(fileId)}/download`;
  return downloadBinary(path, fallbackFilename);
}
