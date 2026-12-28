import type { RunQualityReport } from './runQuality';
import { ApiError, apiRequest, authFetch, createApiErrorFromResponse } from '@/lib/apiClient';
import { copyDownloadBytes } from './downloadTransport';
import { openDownloadFile } from '@/lib/downloads/browserFile';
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
  bctype: 'PERIODIC' | 'ADIABATIC' | 'ADIABATIC_X';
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
  report?: RunQualityReport | null;
  status: InterfaceThicknessStatus;
  createdAt: string;
  updatedAt: string;
  done: number;
  total: number;
  frame: number | null;
  analyzedThroughTimestep?: number | null;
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
      || (payload.analyzedThroughTimestep != null && (!count(payload.analyzedThroughTimestep)
        || payload.status !== 'completed' || payload.analyzedThroughTimestep !== payload.frame))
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
        || typeof summary.bctype !== 'string' || !['PERIODIC', 'ADIABATIC', 'ADIABATIC_X'].includes(summary.bctype)
        || summary.periodicX !== (summary.bctype === 'PERIODIC')
        || summary.periodicZ !== (summary.bctype === 'PERIODIC' || summary.bctype === 'ADIABATIC_X')
        || !isRecord(summary.framesNotMeasured) || Object.values(summary.framesNotMeasured).some(value => typeof value !== 'string')) {
      throw invalid();
    }
  }
  if (payload.status === 'completed' && payload.summary === null) throw invalid();
  return payload as unknown as InterfaceThicknessState;
}

/** 상태 조회나 접수가 불가능할 때 결과 파일 다운로드 오류와 구별한다. */
export class InterfaceThicknessUnavailableError extends Error {}

function mapStatusError(reason: unknown): unknown {
  if (!(reason instanceof ApiError)) return reason;
  // 게이트웨이가 Lab 오류 본문을 대체할 수 있어 502만으로 경로 누락을 단정하지 않는다.
  if (reason.status === 502) {
    return new InterfaceThicknessUnavailableError(
      '계면 두께 분석 서버의 응답을 확인할 수 없습니다. 잠시 후 상태를 다시 확인해 주세요. (502)',
    );
  }
  if (reason.status !== 404) return reason;
  if (reason.code !== 'NOT_FOUND') {
    return new InterfaceThicknessUnavailableError(
      '현재 서버에서 계면 두께 분석 기능을 찾을 수 없습니다. 관리자에게 API 배포 상태를 확인해 달라고 요청해 주세요. (404)',
    );
  }
  return new InterfaceThicknessUnavailableError(
    reason.details?.upstreamStatus === 404
      ? 'Lab에서 해당 실행 또는 계면 두께 분석 경로를 찾을 수 없습니다. (404)'
      : reason.message,
  );
}

/** Lab이 분석 기록을 찾지 못한 경우만 최초 실행을 허용한다. */
export async function getInterfaceThicknessState(
  resultId: string, signal?: AbortSignal,
): Promise<InterfaceThicknessState | null> {
  try {
    return normalizeInterfaceThicknessState(await apiRequest<unknown>(path(resultId), { signal, cache: 'no-store' }));
  } catch (reason) {
    if (reason instanceof ApiError && reason.status === 404 && reason.code === 'NOT_FOUND'
        && reason.details?.upstreamStatus === 404) return null;
    throw mapStatusError(reason);
  }
}

export async function requestInterfaceThickness(
  resultId: string, signal?: AbortSignal,
): Promise<InterfaceThicknessState> {
  try {
    return normalizeInterfaceThicknessState(await apiRequest<unknown>(path(resultId), { method: 'POST', signal }));
  } catch (reason) {
    throw mapStatusError(reason);
  }
}

/** 파일 크기나 전체 전송 시간과 무관하게 인증된 요청의 취소 신호를 유지한다. */
async function artifactResponse(
  resultId: string, filename: InterfaceThicknessArtifact, signal?: AbortSignal,
): Promise<Response> {
  const response = await authFetch(`${path(resultId)}/files/${filename}`, { signal, cache: 'no-store' });
  if (!response.ok) throw await createApiErrorFromResponse(response);
  return response;
}

/** 그래프 미리보기와 직접 저장을 지원하지 않는 브라우저에서 사용한다. */
export async function getInterfaceThicknessArtifact(
  resultId: string, filename: InterfaceThicknessArtifact, signal?: AbortSignal,
): Promise<Blob> {
  const blob = await (await artifactResponse(resultId, filename, signal)).blob();
  if (!blob.size) throw new Error('다운로드한 파일이 비어 있습니다. 다시 시도해 주세요.');
  return blob;
}

/** 사용자 클릭 시 저장 위치부터 선택하고 전체 전송이 성공한 경우에만 파일을 확정한다. */
export async function saveInterfaceThicknessArtifact(
  resultId: string, filename: InterfaceThicknessArtifact, signal: AbortSignal, suggestedName: string = filename,
): Promise<void> {
  const sink = await openDownloadFile(suggestedName, signal);
  try {
    const response = await artifactResponse(resultId, filename, signal);
    const length = response.headers.get('content-length');
    const encoding = response.headers.get('content-encoding');
    const expected = length && (!encoding || encoding === 'identity') ? Number(length) : undefined;
    const size = await copyDownloadBytes(response, signal, Infinity, chunk => sink.write(chunk), expected);
    if (!size) throw new Error('다운로드한 파일이 비어 있습니다. 다시 시도해 주세요.');
    signal.throwIfAborted();
    await sink.close();
  } catch (reason) {
    await sink.abort(reason).catch(() => {});
    throw reason;
  }
}
