import { apiRequest } from '../apiClient';
import { encodePathSegment } from './http';
import { isResearchHash, isResearchRecord } from './researchInputs';
import { parseSimulationDetail, type SimulationDetail } from './simulations';

export interface ResearchDraftStatus {
  status: 'available' | 'stale' | 'applied' | 'not_available';
  simulationId?: string | null;
  parameterSnapshotSha256?: string | null;
  expectedStateSha256?: string | null;
  runtimeReleaseId?: string | null;
  appliedSnapshotFingerprint?: string | null;
  inputTemplate?: string | null;
  tdbFile?: string | null;
  parameterDictionaryVersion?: string | null;
  inputTemplateVersion?: string | null;
}
export interface ApplyResearchDraftBody {
  parameterSnapshotSha256: string;
  expectedStateSha256: string;
}
const path = (sessionId: string, messageId: string): string =>
  `/api/v1/chat-sessions/${encodePathSegment(sessionId)}/messages/${encodePathSegment(messageId)}/research-draft`;

/** Availability comes from the stored proposal and current state, never the visible reply text. */
export function parseResearchDraftStatus(value: unknown): ResearchDraftStatus {
  if (!isResearchRecord(value) || !['available', 'stale', 'applied', 'not_available'].includes(String(value.status))) throw new Error('Invalid research draft response.');
  for (const name of ['parameterSnapshotSha256', 'expectedStateSha256', 'appliedSnapshotFingerprint']) {
    if (value[name] != null && !isResearchHash(value[name])) throw new Error('Invalid research draft fingerprint.');
  }
  for (const name of ['simulationId', 'runtimeReleaseId', 'inputTemplate', 'tdbFile', 'parameterDictionaryVersion', 'inputTemplateVersion']) {
    if (value[name] != null && (typeof value[name] !== 'string' || !value[name] || value[name].length > 1024)) throw new Error('Invalid research draft identity.');
  }
  if (value.status === 'available' && (!isResearchHash(value.parameterSnapshotSha256) || !isResearchHash(value.expectedStateSha256) || !value.runtimeReleaseId)) throw new Error('Unbound research draft cannot be applied.');
  if (value.status === 'applied' && (!isResearchHash(value.parameterSnapshotSha256) || !isResearchHash(value.appliedSnapshotFingerprint) || !value.simulationId)) throw new Error('Invalid applied research draft marker.');
  return value as unknown as ResearchDraftStatus;
}

export async function getResearchDraft(sessionId: string, messageId: string, signal?: AbortSignal): Promise<ResearchDraftStatus> {
  return parseResearchDraftStatus(await apiRequest<unknown>(path(sessionId, messageId), { signal, cache: 'no-store', timeoutMs: 60_000 }));
}

/** Apply only the server's immutable proposal. No parameter literals or Job requests are sent. */
export async function applyResearchDraft(sessionId: string, messageId: string, body: ApplyResearchDraftBody, signal?: AbortSignal): Promise<SimulationDetail> {
  if (!isResearchHash(body.parameterSnapshotSha256) || !isResearchHash(body.expectedStateSha256)) throw new Error('An exact research draft and state are required.');
  const detail = parseSimulationDetail(await apiRequest<unknown>(`${path(sessionId, messageId)}/application`, {
    method: 'POST', body: JSON.stringify(body), signal, timeoutMs: 60_000,
  }));
  // An idempotent repeat may return an input already prepared or used by a Job.
  // Application itself never implies that a separately submitted Job did not run.
  if (detail.chatSessionId !== sessionId || !detail.executionPreparation?.snapshotFingerprint) throw new Error('Research application returned an unexpected simulation identity.');
  return detail;
}
