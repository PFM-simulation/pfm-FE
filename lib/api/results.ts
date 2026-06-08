import { apiRequest } from '../apiClient';
import {
  downloadBinary,
  encodePathSegment,
  withQuery,
  type BinaryDownload,
} from './http';
import type { JobStatus } from './jobs';
import type { SimulationStatus } from './simulations';

export type ResultStatus = 'completed' | 'failed';
export type ResultFileType = 'input' | 'output' | 'log' | 'metadata' | 'image' | 'other';

export interface ResultSummary {
  resultId: string;
  jobId: string;
  status: ResultStatus;
  createdAt: string;
}

export interface ResultFileSummary {
  fileId: string;
  name: string;
  type: ResultFileType;
}

export interface ResultFieldSummary {
  fieldName: string;
  cachedFileCount: number;
  firstTimestep: number | null;
  lastTimestep: number | null;
  totalSizeBytes: number | null;
  catalogStatus: string;
}

export interface ResultDetail {
  resultId: string;
  simulationId: string;
  jobId: string;
  status: ResultStatus;
  completedAt: string | null;
  files: ResultFileSummary[];
  summary: Record<string, unknown> & {
    fields?: string[];
    fieldSummaries?: ResultFieldSummary[];
    jobStatus?: JobStatus;
    simulationStatus?: SimulationStatus;
  };
}

export interface ResultFieldsResponse {
  resultId: string;
  fields: string[];
  items: ResultFieldSummary[];
  totalFiles: number | null;
  totalSizeBytes: number | null;
  catalogStatus: string;
}

export interface ListResultFieldFilesParams {
  page?: number;
  size?: number;
  timestep?: number;
  fromTimestep?: number;
  toTimestep?: number;
  refresh?: boolean;
}

export interface ResultFieldFile {
  fileId: string;
  name: string;
  type: 'output';
  fieldName: string;
  timestep: number | null;
  sizeBytes: number | null;
}

export interface ResultFieldFilesResponse {
  resultId: string;
  fieldName: string;
  items: ResultFieldFile[];
  page: number;
  size: number;
  total: number;
  hasNext: boolean;
  catalogStatus: string;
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
  return apiRequest(`/api/v1/simulations/${encodePathSegment(simulationId)}/results`);
}

export function getResult(resultId: string): Promise<ResultDetail> {
  return apiRequest(`/api/v1/results/${encodePathSegment(resultId)}`);
}

export function listResultFields(
  resultId: string,
): Promise<ResultFieldsResponse> {
  return apiRequest(`/api/v1/results/${encodePathSegment(resultId)}/fields`);
}

export function listResultFieldFiles(
  resultId: string,
  fieldName: string,
  params: ListResultFieldFilesParams = {},
): Promise<ResultFieldFilesResponse> {
  return apiRequest(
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
