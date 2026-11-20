import { apiRequest } from '../apiClient';
import { encodePathSegment } from './http';
import type { ResultQualityEvidence } from './resultQuality';
import type { ResearchMetrics } from './researchMetrics';

export interface AnalysisEvidenceReceipt { status: 'recorded' | 'legacy' }
export interface AnalysisEvidenceSource {
  quality?: ResultQualityEvidence | null;
  researchMetrics?: ResearchMetrics | null;
  simulationId: string; jobId: string; resultId: string;
  fieldName: string; outputTimestep: number; arrayAssociation: 'point' | 'cell'; component: 'scalar' | 'magnitude' | number;
  contentVersion: string; sourceBytesSha256: string;
  physicalTime: number | null; physicalTimeUnit: string | null; fieldUnit: string | null; coordinateUnit: string | null;
  semanticAuthority: string; scope: 'whole_domain' | 'roi'; bounds: [number, number, number, number, number, number]; dimension: 1 | 2 | 3;
  statistics: { minimum: number | null; maximum: number | null; mean: number | null; spatialMean: number | null };
  coverage: { expectedCount: number; selectedCount: number; validCount: number; nonfiniteCount: number; hiddenCount: number; duplicateCount: number; ghostCountsScope: string };
  files: { file_role: string; filename: string; offset_bytes: number; size_bytes: number; content_encoding: string; media_type: string }[];
  guideVersion: string | null; admittedClaims: string[]; claimEvidence: Record<string, string[]>;
  restrictedClaims: { id: string; reason: string }[]; limitations: string[]; qualifiers: string[];
}
export interface AnalysisEvidence {
  schemaVersion: 'pfm.analysis_evidence.v1'; readOnly: true; messageId: string;
  status: 'current' | 'stale' | 'unavailable' | 'legacy'; message: string;
  evidenceId: string | null; recordedAt: string | null; sources: AnalysisEvidenceSource[];
}

/** Reads a server-bound record; never derives a source or statistic from chat prose. */
export async function getAnalysisEvidence(sessionId: string, messageId: string, signal?: AbortSignal): Promise<AnalysisEvidence> {
  const result = await apiRequest<AnalysisEvidence>(`/api/v1/chat-sessions/${encodePathSegment(sessionId)}/messages/${encodePathSegment(messageId)}/evidence`, { signal, timeoutMs: 60_000 });
  if (result.schemaVersion !== 'pfm.analysis_evidence.v1' || result.readOnly !== true || result.messageId !== messageId
    || !['current', 'stale', 'unavailable', 'legacy'].includes(result.status) || !Array.isArray(result.sources)
    || result.sources.length > 2 || (result.status === 'current' && !result.sources.length)
    || (['unavailable', 'legacy'].includes(result.status) && result.sources.length)) {
    throw new Error('근거 응답의 연결 정보를 다시 확인해 주세요.');
  }
  return result;
}

/** Optional receipt failure must not hide the original answer. */
export function parseAnalysisEvidenceReceipt(value: unknown): AnalysisEvidenceReceipt | undefined {
  if (!value || typeof value !== 'object' || !('status' in value)) return undefined;
  return value.status === 'recorded' || value.status === 'legacy' ? { status: value.status } : undefined;
}
