import { apiRequest, type ApiRequestOptions } from '../apiClient';
import { encodePathSegment } from './http';

export type ResultAnalysisRegion =
  | { scope: 'whole_domain'; bounds?: null }
  | { scope: 'roi'; bounds: [number, number, number, number, number, number] };

export type ResultAnalysisTime =
  | { mode: 'output_timestep'; timestep: number }
  | { mode: 'physical_time'; seconds: number; matchPolicy: 'exact' }
  | { mode: 'physical_time'; seconds: number; matchPolicy: 'nearest'; maxDeltaSeconds: number }
  | { mode: 'latest_complete' };

/** Metadata hints only: no arrays, cookies, file paths, or authorization grants. */
export interface ResultRenderedFrame {
  resultId: string;
  fieldName: string;
  arrayAssociation: 'point' | 'cell';
  component: 'scalar' | 'magnitude' | number;
  outputTimestep: number;
  contentVersion: string;
  physicalTime: number | null;
  sourceKind: 'original';
}

export interface ResultAnalysisContextRequest {
  sessionId: string;
  fieldName: string;
  arrayAssociation: 'point' | 'cell';
  component: 'scalar' | 'magnitude' | number;
  time: ResultAnalysisTime;
  region: ResultAnalysisRegion;
  expectedContentVersion?: string;
  expectedPhysicalTime?: number | null;
}

export interface ResultAnalysisContext {
  analysisContextId: string;
  chatAnalysisAvailable: boolean;
  sessionId: string;
  simulationId: string;
  jobId: string;
  resultId: string;
  fieldName: string;
  arrayAssociation: 'point' | 'cell';
  component: 'scalar' | 'magnitude' | number;
  outputTimestep: number;
  contentVersion: string;
  physicalTime: number | null;
  physicalTimeUnit: string | null;
  physicalTimeSeconds: number | null;
  coordinateUnit: string | null;
  fieldUnit: null;
  fieldSemantic: 'unverified';
  arrayMetadataVerified: false;
  requestedTime: ResultAnalysisTime;
  timeDeltaSeconds: number | null;
  region: ResultAnalysisRegion;
  totalSizeBytes: number;
  totalFiles: number;
  readOnly: true;
  warnings: string[];
}

/** Resolve ownership and the original version without changing experiment parameters. */
export function resolveResultAnalysisContext(
  resultId: string,
  body: ResultAnalysisContextRequest,
  options: Partial<Pick<ApiRequestOptions, 'signal' | 'timeoutMs'>> = {},
): Promise<ResultAnalysisContext> {
  return apiRequest<ResultAnalysisContext>(
    `/api/v1/results/${encodePathSegment(resultId)}/analysis-context`,
    { ...options, method: 'POST', body: JSON.stringify(body) },
  );
}

export async function verifyResultChatContext(sessionId: string, frame: ResultRenderedFrame, signal?: AbortSignal): Promise<void> {
  const context = await resolveResultAnalysisContext(frame.resultId, {
    sessionId, fieldName: frame.fieldName, arrayAssociation: frame.arrayAssociation,
    component: frame.component, time: { mode: 'output_timestep', timestep: frame.outputTimestep },
    region: { scope: 'whole_domain' }, expectedContentVersion: frame.contentVersion,
    expectedPhysicalTime: frame.physicalTime,
  }, { signal, timeoutMs: 30_000 });
  if (context.chatAnalysisAvailable !== true) {
    throw new Error('결과 분석 연결을 준비 중입니다. 원본 조회는 계속 사용할 수 있습니다. 운영팀에 분석 연결 확인을 요청해 주세요.');
  }
  if (context.readOnly !== true || context.sessionId !== sessionId || context.resultId !== frame.resultId
    || context.contentVersion !== frame.contentVersion || context.outputTimestep !== frame.outputTimestep
    || context.fieldName !== frame.fieldName || !/^[0-9a-f]{64}$/.test(context.analysisContextId)) {
    throw new Error('표시된 결과와 분석 연결 정보를 다시 확인해 주세요. 화면을 새로고침한 뒤 요청해 주세요.');
  }
}
