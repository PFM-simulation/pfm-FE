import { apiRequest } from '../apiClient';
import { encodePathSegment } from './http';
import { isResearchHash, isResearchRecord } from './researchInputs';
import { getResearchDraft } from './researchDrafts';

export interface ResearchDraftReviewRequest {
  messageId: string;
  parameterSnapshotSha256: string;
  temperatureMinK: number;
  temperatureMaxK: number;
  temperaturePoints: number;
  pressurePa?: number;
}
export interface ResearchDraftReviewReceipt { status: 'recorded' }
export interface ResearchDraftReviewResult {
  schema_version: 'pfm.research_draft_review_result.v1';
  binding: { session_id: string; message_id: string; simulation_id: string; analysis_id: string;
    content_sha256: string; parameter_snapshot_sha256: string; runtime_release_id: string };
  status: 'completed' | 'needs_input' | 'invalid_request' | 'failed' | 'timeout' | 'busy';
  read_only: true;
  runtime: Record<string, unknown>;
  input_summary: Record<string, unknown>;
  findings: { code: string; severity: 'info' | 'warning' | 'error'; message: string; input_names: string[]; claim_ids: string[] }[];
  thermodynamic_result: Record<string, unknown>;
  thermodynamic_result_sha256: string;
  limitations: string[];
}
export interface ResearchDraftReviewResponse { status: 'available' | 'not_available'; review: ResearchDraftReviewResult | null }
const text = (value: unknown, max = 2048): value is string => typeof value === 'string' && value.length <= max;
const texts = (value: unknown, max: number, length = 128): value is string[] => Array.isArray(value) && value.length <= max && value.every(item => text(item, length));

export function isResearchDraftReviewRequest(value: unknown): value is ResearchDraftReviewRequest {
  if (!isResearchRecord(value)) return false;
  return text(value.messageId, 128) && !!value.messageId && isResearchHash(value.parameterSnapshotSha256)
    && typeof value.temperatureMinK === 'number' && Number.isFinite(value.temperatureMinK) && value.temperatureMinK > 0
    && typeof value.temperatureMaxK === 'number' && Number.isFinite(value.temperatureMaxK) && value.temperatureMaxK > value.temperatureMinK && value.temperatureMaxK <= 20000
    && Number.isInteger(value.temperaturePoints) && Number(value.temperaturePoints) >= 2 && Number(value.temperaturePoints) <= 121
    && (value.pressurePa === undefined || (typeof value.pressurePa === 'number' && Number.isFinite(value.pressurePa) && value.pressurePa > 0 && value.pressurePa <= 1e11));
}

/** Capability and immutable identity check prevents old APIs from treating a review as generation. */
export async function verifyResearchDraftReview(sessionId: string, request: ResearchDraftReviewRequest, signal?: AbortSignal): Promise<void> {
  if (!isResearchDraftReviewRequest(request)) throw new Error('Check the temperature range, point count and pressure.');
  const draft = await getResearchDraft(sessionId, request.messageId, signal);
  if (draft.status === 'not_available' || draft.parameterSnapshotSha256 !== request.parameterSnapshotSha256 || !draft.runtimeReleaseId) throw new Error('The original draft binding is unavailable.');
}

export function parseResearchDraftReviewReceipt(value: unknown): ResearchDraftReviewReceipt | undefined {
  return isResearchRecord(value) && value.status === 'recorded' ? { status: 'recorded' } : undefined;
}

/** Numeric results stay attached to their original draft, even after the current editor changes. */
export function parseResearchDraftReview(value: unknown, sessionId: string): ResearchDraftReviewResponse {
  if (!isResearchRecord(value) || !['available', 'not_available'].includes(String(value.status))) throw new Error('Invalid draft review response.');
  if (value.status === 'not_available') {
    if (value.review !== null) throw new Error('Unavailable draft review must be hidden.');
    return { status: 'not_available', review: null };
  }
  const review = value.review;
  if (!isResearchRecord(review) || review.schema_version !== 'pfm.research_draft_review_result.v1' || review.read_only !== true
    || !['completed', 'needs_input', 'invalid_request', 'failed', 'timeout', 'busy'].includes(String(review.status))
    || !isResearchRecord(review.binding) || review.binding.session_id !== sessionId
    || !['session_id', 'message_id', 'simulation_id', 'analysis_id'].every(key => text(review.binding[key], 128) && !!review.binding[key])
    || !['content_sha256', 'parameter_snapshot_sha256', 'runtime_release_id'].every(key => isResearchHash(review.binding[key]))
    || !isResearchRecord(review.runtime) || !isResearchRecord(review.input_summary) || !isResearchRecord(review.thermodynamic_result)
    || !isResearchHash(review.thermodynamic_result_sha256) || !texts(review.limitations, 32, 2048)
    || !Array.isArray(review.findings) || review.findings.length > 300) throw new Error('Invalid bound draft review.');
  for (const item of review.findings) {
    if (!isResearchRecord(item) || !text(item.code, 128) || !text(item.message) || !['info', 'warning', 'error'].includes(String(item.severity))
      || !texts(item.input_names, 1024) || !texts(item.claim_ids, 256)) throw new Error('Invalid draft review finding.');
  }
  return value as unknown as ResearchDraftReviewResponse;
}

export async function getResearchDraftReview(sessionId: string, messageId: string, signal?: AbortSignal): Promise<ResearchDraftReviewResponse> {
  return parseResearchDraftReview(await apiRequest<unknown>(`/api/v1/chat-sessions/${encodePathSegment(sessionId)}/messages/${encodePathSegment(messageId)}/research-draft-review`, {
    signal, cache: 'no-store', timeoutMs: 60_000,
  }), sessionId);
}
