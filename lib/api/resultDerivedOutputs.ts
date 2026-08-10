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

interface DohyenDerivedOutputContentPayload {
  tool?: unknown;
  sourceTimestep?: unknown;
  field?: unknown;
  physicalTime?: unknown;
  filename?: unknown;
  content?: unknown;
  contentEncoding?: unknown;
  mediaType?: unknown;
  sizeBytes?: unknown;
  pieceFiles?: unknown;
  totalPieceFiles?: unknown;
}

function buildDohyenPath(resultId: string, outputTimestep?: number): string {
  const basePath = `/api/v1/results/${encodePathSegment(resultId)}/derived-outputs/dohyen`;
  return outputTimestep === undefined ? basePath : `${basePath}/${outputTimestep}`;
}

function normalizeDohyenDerivedOutputState(
  payload: unknown,
  expectedTimestep: number,
): DohyenDerivedOutputState {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('Dohyen lifecycle 응답 형식이 올바르지 않습니다.');
  }

  const state = payload as Record<string, unknown>;
  const hasValidPhysicalTime = state.physicalTime === null || (
    typeof state.physicalTime === 'number' && Number.isFinite(state.physicalTime)
  );
  const hasValidStatus = [
    'queued',
    'running',
    'completed',
    'failed',
  ].includes(String(state.status));
  const hasValidNullableTimestamp = (value: unknown) => (
    value === null || typeof value === 'string'
  );
  const hasValidNullableError = (value: unknown) => (
    value === null || typeof value === 'string'
  );

  if (
    state.outputTimestep !== expectedTimestep
    || !hasValidPhysicalTime
    || !hasValidStatus
    || typeof state.createdAt !== 'string'
    || typeof state.updatedAt !== 'string'
    || !hasValidNullableTimestamp(state.startedAt)
    || !hasValidNullableTimestamp(state.completedAt)
    || !hasValidNullableError(state.errorCode)
    || !hasValidNullableError(state.errorMessage)
  ) {
    throw new Error('Dohyen lifecycle 응답 형식이 올바르지 않습니다.');
  }

  return {
    outputTimestep: state.outputTimestep as number,
    physicalTime: state.physicalTime as number | null,
    status: state.status as DohyenDerivedOutputState['status'],
    createdAt: state.createdAt as string,
    updatedAt: state.updatedAt as string,
    startedAt: state.startedAt as string | null,
    completedAt: state.completedAt as string | null,
    errorCode: state.errorCode as string | null,
    errorMessage: state.errorMessage as string | null,
  };
}

export async function requestDohyenDerivedOutput(
  resultId: string,
  outputTimestep: number,
  params: Pick<GetResultFieldTimestepContentParams, 'priority' | 'signal'> = {},
): Promise<DohyenDerivedOutputState> {
  const response = await apiRequest<unknown>(buildDohyenPath(resultId), {
    method: 'POST',
    body: JSON.stringify({ outputTimestep }),
    priority: params.priority,
    signal: params.signal,
  });

  return normalizeDohyenDerivedOutputState(response, outputTimestep);
}

export async function getDohyenDerivedOutputState(
  resultId: string,
  outputTimestep: number,
  params: Pick<GetResultFieldTimestepContentParams, 'priority' | 'signal'> = {},
): Promise<DohyenDerivedOutputState> {
  const response = await apiRequest<unknown>(buildDohyenPath(resultId, outputTimestep), {
    priority: params.priority,
    signal: params.signal,
  });

  return normalizeDohyenDerivedOutputState(response, outputTimestep);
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

function normalizeDohyenContentResponse(
  payload: unknown,
  expectedTimestep: number,
): DohyenDerivedOutputContentResponse {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('Dohyen content 응답 형식이 올바르지 않습니다.');
  }

  const response = payload as DohyenDerivedOutputContentPayload;

  if (
    response.tool !== 'dohyen'
    || typeof response.sourceTimestep !== 'number'
    || !Number.isInteger(response.sourceTimestep)
    || response.sourceTimestep !== expectedTimestep
    || response.field !== 'ElectricPotential_V'
    || (
      response.physicalTime !== null
      && (typeof response.physicalTime !== 'number' || !Number.isFinite(response.physicalTime))
    )
    || typeof response.filename !== 'string'
    || typeof response.content !== 'string'
    || typeof response.contentEncoding !== 'string'
    || typeof response.mediaType !== 'string'
    || typeof response.sizeBytes !== 'number'
    || !Number.isInteger(response.sizeBytes)
    || response.sizeBytes < 0
    || !Array.isArray(response.pieceFiles)
    || typeof response.totalPieceFiles !== 'number'
    || !Number.isInteger(response.totalPieceFiles)
    || response.totalPieceFiles < 0
    || response.totalPieceFiles !== response.pieceFiles.length
  ) {
    throw new Error('Dohyen content 응답 형식이 올바르지 않습니다.');
  }

  const normalizedPieceFiles = response.pieceFiles.map((pieceFile) => {
    if (!pieceFile || typeof pieceFile !== 'object' || Array.isArray(pieceFile)) {
      throw new Error('Dohyen VTR piece 응답 형식이 올바르지 않습니다.');
    }

    const piece = pieceFile as Record<string, unknown>;
    const fileRole = piece.fileRole ?? piece.file_role;
    const contentEncoding = piece.contentEncoding ?? piece.content_encoding;
    const mediaType = piece.mediaType ?? piece.media_type;
    const sizeBytes = piece.sizeBytes ?? piece.size_bytes;

    if (
      typeof fileRole !== 'string'
      || typeof piece.filename !== 'string'
      || typeof piece.content !== 'string'
      || typeof contentEncoding !== 'string'
      || typeof mediaType !== 'string'
      || typeof sizeBytes !== 'number'
      || !Number.isInteger(sizeBytes)
      || sizeBytes < 0
    ) {
      throw new Error('Dohyen VTR piece 응답 형식이 올바르지 않습니다.');
    }

    return {
      fileRole,
      filename: piece.filename,
      content: piece.content,
      contentEncoding,
      mediaType,
      sizeBytes,
    };
  });

  return {
    tool: 'dohyen',
    sourceTimestep: response.sourceTimestep,
    field: 'ElectricPotential_V',
    physicalTime: response.physicalTime as number | null,
    filename: response.filename,
    content: response.content,
    contentEncoding: response.contentEncoding,
    mediaType: response.mediaType,
    sizeBytes: response.sizeBytes,
    pieceFiles: normalizedPieceFiles,
    totalPieceFiles: response.totalPieceFiles,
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
    include_pieces: params.includePieces,
  });

  const response = normalizeDohyenContentResponse(
    await apiRequest<unknown>(path, {
      priority: params.priority,
      signal: params.signal,
    }),
    outputTimestep,
  );

  return toViewerContent(response);
}
