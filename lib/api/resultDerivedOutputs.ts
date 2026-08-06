import { apiRequest } from '../apiClient';
import { encodePathSegment, withQuery } from './http';
import type {
  GetResultFieldTimestepContentParams,
  ResultFieldTimestepContentResponse,
} from './results';

export type DohyenDerivedOutputStatus = 'queued' | 'running' | 'completed' | 'failed';

export interface DohyenDerivedOutputState {
  outputTimestep: number;
  physicalTime: number | null;
  status: DohyenDerivedOutputStatus;
  createdAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  errorCode: string | null;
  errorMessage: string | null;
}

function buildDohyenPath(resultId: string, outputTimestep?: number): string {
  const basePath = `/api/v1/results/${encodePathSegment(resultId)}/derived-outputs/dohyen`;
  return outputTimestep === undefined ? basePath : `${basePath}/${outputTimestep}`;
}

export function requestDohyenDerivedOutput(
  resultId: string,
  outputTimestep: number,
): Promise<DohyenDerivedOutputState> {
  return apiRequest<DohyenDerivedOutputState>(buildDohyenPath(resultId), {
    method: 'POST',
    body: JSON.stringify({ outputTimestep }),
  });
}

export function getDohyenDerivedOutputState(
  resultId: string,
  outputTimestep: number,
): Promise<DohyenDerivedOutputState> {
  return apiRequest<DohyenDerivedOutputState>(buildDohyenPath(resultId, outputTimestep));
}

export function getDohyenDerivedOutputContent(
  resultId: string,
  outputTimestep: number,
  params: GetResultFieldTimestepContentParams = {},
): Promise<ResultFieldTimestepContentResponse> {
  const path = withQuery(`${buildDohyenPath(resultId, outputTimestep)}/content`, {
    includePieces: params.includePieces,
  });

  return apiRequest<ResultFieldTimestepContentResponse>(path, {
    priority: params.priority,
    signal: params.signal,
  });
}
