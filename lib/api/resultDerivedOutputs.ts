import { apiRequest } from '../apiClient';
import { encodePathSegment, withQuery } from './http';
import type {
  GetResultFieldTimestepContentParams,
  ResultFieldTimestepContentResponse,
  ResultFieldTimestepPieceFile,
} from './results';

export type DohyenDerivedOutputStatus = 'queued' | 'running' | 'completed' | 'failed';

export interface DohyenDerivedOutputState {
  outputTimestep: number;
  physicalTime: number | null;
  status: DohyenDerivedOutputStatus;
  createdAt: string;
  updatedAt: string;
  startedAt: string | null;
  completedAt: string | null;
  errorCode: string | null;
  errorMessage: string | null;
}

interface DohyenDerivedOutputPieceFile {
  fileRole: string;
  filename: string;
  content: string;
  contentEncoding: string;
  mediaType: string;
  sizeBytes: number;
}

interface DohyenDerivedOutputContentResponse {
  tool: 'dohyen';
  sourceTimestep: number;
  field: 'ElectricPotential_V';
  physicalTime: number | null;
  filename: string;
  content: string;
  contentEncoding: string;
  mediaType: string;
  sizeBytes: number;
  pieceFiles: DohyenDerivedOutputPieceFile[];
  totalPieceFiles: number;
}

function buildDohyenPath(resultId: string, outputTimestep?: number): string {
  const basePath = `/api/v1/results/${encodePathSegment(resultId)}/derived-outputs/dohyen`;
  return outputTimestep === undefined ? basePath : `${basePath}/${outputTimestep}`;
}

export function requestDohyenDerivedOutput(
  resultId: string,
  outputTimestep: number,
  params: Pick<GetResultFieldTimestepContentParams, 'priority' | 'signal'> = {},
): Promise<DohyenDerivedOutputState> {
  return apiRequest<DohyenDerivedOutputState>(buildDohyenPath(resultId), {
    method: 'POST',
    body: JSON.stringify({ outputTimestep }),
    priority: params.priority,
    signal: params.signal,
  });
}

export function getDohyenDerivedOutputState(
  resultId: string,
  outputTimestep: number,
  params: Pick<GetResultFieldTimestepContentParams, 'priority' | 'signal'> = {},
): Promise<DohyenDerivedOutputState> {
  return apiRequest<DohyenDerivedOutputState>(buildDohyenPath(resultId, outputTimestep), {
    priority: params.priority,
    signal: params.signal,
  });
}

function toViewerPieceFile(
  pieceFile: DohyenDerivedOutputPieceFile,
): ResultFieldTimestepPieceFile {
  return {
    file_role: pieceFile.fileRole,
    filename: pieceFile.filename,
    content: pieceFile.content,
    content_encoding: pieceFile.contentEncoding,
    media_type: pieceFile.mediaType,
    size_bytes: pieceFile.sizeBytes,
  };
}

function toViewerContent(
  response: DohyenDerivedOutputContentResponse,
): ResultFieldTimestepContentResponse {
  return {
    field: response.field,
    timestep: response.sourceTimestep,
    physical_time: response.physicalTime,
    filename: response.filename,
    content: response.content,
    content_encoding: response.contentEncoding,
    media_type: response.mediaType,
    size_bytes: response.sizeBytes,
    piece_files: response.pieceFiles.map(toViewerPieceFile),
    total_piece_files: response.totalPieceFiles,
  };
}

export async function getDohyenDerivedOutputContent(
  resultId: string,
  outputTimestep: number,
  params: GetResultFieldTimestepContentParams = {},
): Promise<ResultFieldTimestepContentResponse> {
  const path = withQuery(`${buildDohyenPath(resultId, outputTimestep)}/content`, {
    includePieces: params.includePieces,
  });

  const response = await apiRequest<DohyenDerivedOutputContentResponse>(path, {
    priority: params.priority,
    signal: params.signal,
  });

  return toViewerContent(response);
}
