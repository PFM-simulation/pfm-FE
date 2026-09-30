import { apiRequest } from '../apiClient';
import { encodePathSegment, withQuery } from './http';
import { getVisualizationTransferGzip } from './visualizationTransferSettings';
import {
  loadChunkedVisualizationContent,
  normalizeVisualizationContentManifest,
  type VisualizationContentManifest,
} from './visualizationContentChunks';
import { requestVisualizationManifest } from './visualizationManifestRequests';
import { withVisualizationContentRetry, type VisualizationRetryBudget } from './visualizationContentRetry';
import type {
  GetResultFieldTimestepContentParams,
  ResultFieldTimestepContentResponse,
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

interface DohyenDerivedOutputContentManifest extends VisualizationContentManifest {
  tool: 'dohyen';
  sourceTimestep: number;
  field: 'ElectricPotential_V';
  physicalTime: number | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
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
    throw new Error('전기화학 전위 분석 상태 응답 형식이 올바르지 않습니다.');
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
    throw new Error('전기화학 전위 분석 상태 응답 형식이 올바르지 않습니다.');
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

function normalizeDohyenContentManifest(
  payload: unknown,
  expectedTimestep: number,
): DohyenDerivedOutputContentManifest {
  if (!isRecord(payload)) {
    throw new Error('전기화학 전위 분석 결과 응답 형식이 올바르지 않습니다.');
  }

  if (
    payload.tool !== 'dohyen'
    || payload.sourceTimestep !== expectedTimestep
    || payload.field !== 'ElectricPotential_V'
    || (
      payload.physicalTime !== null
      && (typeof payload.physicalTime !== 'number' || !Number.isFinite(payload.physicalTime))
    )
  ) {
    throw new Error('전기화학 전위 분석 결과 응답 형식이 올바르지 않습니다.');
  }

  try {
    return {
      tool: 'dohyen',
      sourceTimestep: expectedTimestep,
      field: 'ElectricPotential_V',
      physicalTime: payload.physicalTime as number | null,
      ...normalizeVisualizationContentManifest(payload, 'camelCase'),
    };
  } catch {
    throw new Error('전기화학 전위 분석 결과 응답 형식이 올바르지 않습니다.');
  }
}

async function getDohyenDerivedOutputContentManifest(
  resultId: string,
  outputTimestep: number,
  params: Pick<GetResultFieldTimestepContentParams, 'priority' | 'signal' | 'retryBudget'>,
): Promise<DohyenDerivedOutputContentManifest> {
  const retryBudget: VisualizationRetryBudget = params.retryBudget ?? { used: params.priority === 'low' ? 2 : 0 };
  retryBudget.resourceKey ??= `${buildDohyenPath(resultId, outputTimestep)}/content`;
  const payload = await withVisualizationContentRetry(
    requestSignal => requestVisualizationManifest(`${buildDohyenPath(resultId, outputTimestep)}/content`, {
      priority: params.priority,
      signal: requestSignal,
    }),
    params.signal,
    retryBudget,
  );

  return normalizeDohyenContentManifest(payload, outputTimestep);
}

export async function getDohyenDerivedOutputContent(
  resultId: string,
  outputTimestep: number,
  params: GetResultFieldTimestepContentParams = {},
): Promise<ResultFieldTimestepContentResponse> {
  params = { ...params, retryBudget: params.retryBudget ?? { used: params.priority === 'low' ? 2 : 0 } };
  const contentPath = `${buildDohyenPath(resultId, outputTimestep)}/content`;
  const gzip = getVisualizationTransferGzip();
  const loaded = await loadChunkedVisualizationContent({
    loadManifest: signal => getDohyenDerivedOutputContentManifest(
      resultId,
      outputTimestep,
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
    field: 'ElectricPotential_V',
    timestep: outputTimestep,
    physical_time: loaded.manifest.physicalTime,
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
