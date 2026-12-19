import { apiRequest } from '@/lib/apiClient';
import type { ChatSessionDetail } from './chatSessions';
import { getHistoricalJobInputFile, getJob } from './jobs';
import { getResult } from './results';
import type { QualityTarget } from './resultQualityAssessments';
import type { ThermodynamicDatabaseCapabilitiesResponse, ThermodynamicDatabasePreviewResponse } from './simulations';

export interface QualityReferenceRequest {
  mode: 'quality_reference'; database: string; database_content: string; phase_catalog: string[]; solver_input: string;
}
export interface QualityReference {
  engine: 'pycalphad+scheil'; database: string; inputSha256: string; tdbSha256: string;
  compositionPercent: Record<string, number>; compositionBasis: 'weight_percent'; equilibriumPhases: string[];
  temperatureRange: Record<string, number | boolean | null>; databaseRepairs: string[];
  scheil: {
    expectedPhases: string[]; phaseOrder: string[] | null;
    onsetGroups: { temperatureK: number; phases: string[] }[];
    adaptive: true; converged: boolean; reason?: 'SCHEIL_STOP_NOT_CONVERGED'; stepK: number; liquidStopFraction: number; phaseDetectionFraction: number;
    startTemperatureK: number; endTemperatureK: number;
  };
}

const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const names = (value: unknown): value is string[] => Array.isArray(value) && value.length > 0 && value.every(item => typeof item === 'string' && item.length > 0 && item.length <= 120) && new Set(value).size === value.length;
async function sha256(value: string) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))))
    .map(byte => byte.toString(16).padStart(2, '0')).join('');
}

/** 실행 확정 입력·선택 TDB만 사용한다. 편집 중인 세션 파라미터로 바꾸지 않는다. */
export async function calculateQualityReference(target: QualityTarget, signal: AbortSignal): Promise<QualityReference> {
  const [session, result] = await Promise.all([
    apiRequest<ChatSessionDetail>(`/api/v1/chat-sessions/${encodeURIComponent(target.sessionId)}`, { signal }), getResult(target.resultId, { sync: false, signal }),
  ]);
  if (session.sessionId !== target.sessionId || session.linkedSimulationId !== result.simulationId || result.resultId !== target.resultId)
    throw new Error('선택한 세션의 원본 결과를 확인해 주세요.');
  const [job, input] = await Promise.all([
    getJob(result.jobId, { sync: false }, { signal }), getHistoricalJobInputFile(result.jobId, { signal }),
  ]);
  const snapshot = job.finalParameterSnapshot ?? job.parameterSnapshot;
  const database = snapshot?.tdbFile;
  if (job.jobId !== result.jobId || job.simulationId !== result.simulationId || input.filename !== 'AA_PFM_input.TXT'
      || typeof database !== 'string' || !database.trim()) throw new Error('실행 당시 AA 입력과 선택 TDB가 필요합니다. 원본 입력을 확인해 주세요.');
  const prefix = `/api/v1/thermodynamic-databases/${encodeURIComponent(database)}`;
  const [capabilities, preview] = await Promise.all([
    apiRequest<ThermodynamicDatabaseCapabilitiesResponse>(`${prefix}/capabilities`, { signal }),
    apiRequest<ThermodynamicDatabasePreviewResponse>(`${prefix}/preview`, { signal }),
  ]);
  if (capabilities.tdbFile !== database || preview.tdbFile !== database) throw new Error('선택한 TDB 출처를 확인해 주세요.');
  const payload: QualityReferenceRequest = { mode: 'quality_reference', database, database_content: preview.content,
    phase_catalog: capabilities.phases, solver_input: input.content };
  const response = await fetch('/api/phase-calculator/quality-reference', {
    method: 'POST', signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), cache: 'no-store',
  });
  const value: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new Error(record(value) && record(value.error) && typeof value.error.message === 'string' ? value.error.message : '평형·Scheil 참조 계산을 완료하지 못했습니다.');
  return validateQualityReference(value, database, await sha256(input.content), await sha256(preview.content));
}

/** 두 계산과 원문 지문을 검증하고 동시 출현 상에 임의의 순서를 부여하지 않는다. */
export function validateQualityReference(value: unknown, database: string, inputHash: string, tdbHash: string): QualityReference {
  const invalid = () => { throw new Error('평형·Scheil 계산 응답과 원본 출처를 확인해 주세요.'); };
  if (!record(value) || value.engine !== 'pycalphad+scheil' || value.database !== database || value.inputSha256 !== inputHash || value.tdbSha256 !== tdbHash
      || value.compositionBasis !== 'weight_percent' || !record(value.compositionPercent)
      || !Object.values(value.compositionPercent).every(item => typeof item === 'number' && Number.isFinite(item) && item > 0 && item <= 100)
      || Math.abs(Object.values(value.compositionPercent).reduce<number>((sum, item) => sum + Number(item), 0) - 100) > 1e-6
      || !names(value.equilibriumPhases) || !record(value.temperatureRange) || !Array.isArray(value.databaseRepairs)
      || !value.databaseRepairs.every(item => typeof item === 'string') || !record(value.scheil)) return invalid();
  const s = value.scheil;
  if (s.adaptive !== true || s.stepK !== 5 || s.liquidStopFraction !== 0.0001 || s.phaseDetectionFraction !== 1e-6 || typeof s.converged !== 'boolean' || !Array.isArray(s.expectedPhases) || s.expectedPhases.length > 8 || !Array.isArray(s.onsetGroups)
      || ![s.stepK, s.liquidStopFraction, s.phaseDetectionFraction, s.startTemperatureK, s.endTemperatureK].every(item => typeof item === 'number' && Number.isFinite(item) && item > 0)
      || Number(s.endTemperatureK) > Number(s.startTemperatureK)) return invalid();
  if (!s.converged) {
    if (s.reason !== 'SCHEIL_STOP_NOT_CONVERGED' || s.expectedPhases.length || s.phaseOrder !== null || s.onsetGroups.length) return invalid();
    return value as unknown as QualityReference;
  }
  if (!names(s.expectedPhases) || !s.onsetGroups.length) return invalid();
  let previous = Number(s.startTemperatureK);
  const flattened: string[] = [s.expectedPhases[0]];
  let tied = false;
  for (const group of s.onsetGroups) {
    if (!record(group) || typeof group.temperatureK !== 'number' || !Number.isFinite(group.temperatureK) || group.temperatureK > previous
        || group.temperatureK < Number(s.endTemperatureK) || !names(group.phases)) return invalid();
    previous = group.temperatureK; flattened.push(...group.phases); tied ||= group.phases.length > 1;
  }
  if (JSON.stringify(flattened) !== JSON.stringify(s.expectedPhases)
      || (tied ? s.phaseOrder !== null : JSON.stringify(s.phaseOrder) !== JSON.stringify(flattened))) return invalid();
  return value as unknown as QualityReference;
}
