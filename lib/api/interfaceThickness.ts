import { apiRequest, authFetch, createApiErrorFromResponse } from '@/lib/apiClient';
import { encodePathSegment } from './http';

export type InterfaceThicknessStatus = 'queued' | 'running' | 'completed' | 'failed';
export type InterfaceThicknessArtifact = 'summary.json' | 'frames.csv' | 'points.csv' | 'thickness_vs_frame.png';

export interface InterfaceThicknessSummary {
  version: string;
  nFrames: number;
  nFramesMeasured: number;
  nPoints: number;
  widthint: number;
  dxlM: number;
  bctype: 'PERIODIC' | 'ADIABATIC';
  periodicX: boolean;
  periodicZ: boolean;
  gridSpacingUm: number;
  referenceThicknessGrid: number;
  referenceThicknessUm: number;
  framesNotMeasured: Record<string, string>;
  meanThicknessGrid: number | null;
  meanThicknessUm: number | null;
  meanAbsDevGrid: number | null;
  meanAbsDevUm: number | null;
  meanAbsDevPct: number | null;
  minThicknessGrid: number | null;
  maxThicknessGrid: number | null;
}

export interface InterfaceThicknessState {
  status: InterfaceThicknessStatus;
  createdAt: string;
  updatedAt: string;
  done: number;
  total: number;
  frame: number | null;
  frameStatus: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  summary: InterfaceThicknessSummary | null;
}

function path(resultId: string): string {
  return `/api/v1/results/${encodePathSegment(resultId)}/derived-outputs/interface-thickness`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** 서버 계약의 누락이나 비유한 값을 성공한 계산으로 표시하지 않는다. */
export function normalizeInterfaceThicknessState(payload: unknown): InterfaceThicknessState {
  const invalid = () => new Error('계면 두께 분석 응답 형식이 올바르지 않습니다.');
  const finite = (value: unknown) => typeof value === 'number' && Number.isFinite(value);
  const count = (value: unknown) => finite(value) && Number.isInteger(value) && (value as number) >= 0;
  if (!isRecord(payload) || !['queued', 'running', 'completed', 'failed'].includes(String(payload.status))
      || !count(payload.done) || !count(payload.total) || (payload.done as number) > (payload.total as number)
      || typeof payload.createdAt !== 'string' || typeof payload.updatedAt !== 'string'
      || (payload.frame !== null && !count(payload.frame))
      || ['frameStatus', 'errorCode', 'errorMessage'].some(key => payload[key] !== null && typeof payload[key] !== 'string')) {
    throw invalid();
  }
  if (payload.summary !== null) {
    const summary = payload.summary;
    if (!isRecord(summary) || typeof summary.version !== 'string'
        || ['nFrames', 'nFramesMeasured', 'nPoints'].some(key => !count(summary[key]))
        || ['widthint', 'dxlM', 'gridSpacingUm', 'referenceThicknessGrid', 'referenceThicknessUm'].some(
          key => !finite(summary[key]) || (summary[key] as number) <= 0,
        )
        || ['meanThicknessGrid', 'meanThicknessUm', 'meanAbsDevGrid', 'meanAbsDevUm', 'meanAbsDevPct', 'minThicknessGrid', 'maxThicknessGrid'].some(
          key => summary[key] !== null && !finite(summary[key]),
        )
        || !['PERIODIC', 'ADIABATIC'].includes(String(summary.bctype))
        || typeof summary.periodicX !== 'boolean' || typeof summary.periodicZ !== 'boolean'
        || !isRecord(summary.framesNotMeasured) || Object.values(summary.framesNotMeasured).some(value => typeof value !== 'string')) {
      throw invalid();
    }
  }
  if (payload.status === 'completed' && payload.summary === null) throw invalid();
  return payload as unknown as InterfaceThicknessState;
}

/** GET은 이전 실행을 복원하고 POST만 새 분석을 접수한다. */
export async function getInterfaceThicknessState(
  resultId: string, signal?: AbortSignal,
): Promise<InterfaceThicknessState> {
  return normalizeInterfaceThicknessState(await apiRequest<unknown>(path(resultId), { signal, cache: 'no-store' }));
}

export async function requestInterfaceThickness(
  resultId: string, signal?: AbortSignal,
): Promise<InterfaceThicknessState> {
  return normalizeInterfaceThicknessState(await apiRequest<unknown>(path(resultId), { method: 'POST', signal }));
}

/** 인증과 토큰 갱신을 통과한 Blob만 이미지·다운로드에 사용한다. */
export async function getInterfaceThicknessArtifact(
  resultId: string, filename: InterfaceThicknessArtifact, signal?: AbortSignal,
): Promise<Blob> {
  const response = await authFetch(`${path(resultId)}/files/${filename}`, { signal, timeoutMs: 120_000, cache: 'no-store' });
  if (!response.ok) throw await createApiErrorFromResponse(response);
  return response.blob();
}
