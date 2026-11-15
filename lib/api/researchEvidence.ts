import { apiRequest } from '../apiClient';
import { encodePathSegment } from './http';
import { isResearchHash, isResearchRecord, parseResearchInputPackage, type ResearchCase, type ResearchClaim, type ResearchSource } from './researchInputs';

export interface ResearchEvidenceReceipt { status: 'recorded' }
export interface ResearchClaimReview extends ResearchClaim {
  status: 'proposed' | 'needs_review' | 'not_selected';
  canonical_spec_path?: string | null;
  reason: string;
  worker_eligible: boolean;
}
export interface ResearchParameterReview {
  input_name: string;
  value: string;
  provenance_kind: 'imported_claim' | 'user_fixed' | 'ontology' | 'template' | 'tdb' | 'assumption';
  source_tag: string;
  claim_ids: string[];
  source_ids: string[];
  unit: string | null;
  mapping_note: string;
}
export interface ResearchEvidenceReview {
  schema_version: 'pfm.research_evidence_review.v1';
  analysis_id: string;
  content_sha256: string;
  selected_case_id: string;
  selected_claim_ids: string[];
  status: 'ready' | 'needs_review' | 'invalid';
  sources: ResearchSource[];
  case: ResearchCase;
  claims: ResearchClaimReview[];
  parameters: ResearchParameterReview[];
  limitations: string[];
  generated_input_sha256?: string;
  parameter_snapshot_sha256?: string;
}
export interface ResearchEvidenceResponse {
  status: 'available' | 'not_available' | 'stale';
  review: ResearchEvidenceReview | null;
}
const text = (value: unknown, maximum = 4096): value is string => typeof value === 'string' && value.length <= maximum;
const ids = (value: unknown, maximum: number): value is string[] => Array.isArray(value) && value.length <= maximum
  && value.every(item => text(item, 128) && item.length > 0) && new Set(value).size === value.length;

/** Bind review display to its structured sources, not to citations inferred from reply prose. */
export function parseResearchEvidence(value: unknown): ResearchEvidenceResponse {
  if (!isResearchRecord(value) || !['available', 'not_available', 'stale'].includes(String(value.status))) throw new Error('Invalid research evidence response.');
  if (value.status === 'not_available') {
    if (value.review !== null) throw new Error('Unavailable research evidence must be hidden.');
    return { status: 'not_available', review: null };
  }
  const review = value.review;
  if (!isResearchRecord(review) || review.schema_version !== 'pfm.research_evidence_review.v1'
    || !isResearchHash(review.content_sha256) || !['ready', 'needs_review', 'invalid'].includes(String(review.status))
    || !ids(review.selected_claim_ids, 256) || !review.selected_claim_ids.length
    || !Array.isArray(review.parameters) || review.parameters.length > 2048
    || !Array.isArray(review.limitations) || review.limitations.length > 64 || !review.limitations.every(item => text(item))
    || [review.generated_input_sha256, review.parameter_snapshot_sha256].some(hash => hash !== undefined && !isResearchHash(hash))) throw new Error('Invalid research review.');
  const packet = parseResearchInputPackage({ schema_version: 'pfm.research_evidence.v1', analysis_id: review.analysis_id,
    analysis_version: 'review', sources: review.sources, cases: [review.case], claims: review.claims });
  if (packet.cases[0].case_id !== review.selected_case_id) throw new Error('Research review case mismatch.');
  const sourceIds = new Set(packet.sources.map(source => source.source_id));
  const claimIds = new Set(packet.claims.map(claim => claim.claim_id));
  if (review.selected_claim_ids.some(id => !claimIds.has(id))) throw new Error('Research review claim mismatch.');
  for (const claim of review.claims as unknown[]) {
    if (!isResearchRecord(claim) || !['proposed', 'needs_review', 'not_selected'].includes(String(claim.status))
      || !text(claim.reason) || typeof claim.worker_eligible !== 'boolean'
      || !(claim.canonical_spec_path == null || text(claim.canonical_spec_path, 256))) throw new Error('Invalid research claim review.');
  }
  const parameters = new Set<string>();
  for (const row of review.parameters) {
    if (!isResearchRecord(row) || !text(row.input_name, 128) || !row.input_name || parameters.has(row.input_name)
      || !text(row.value, 4096) || !text(row.source_tag, 128) || !text(row.mapping_note)
      || !['imported_claim', 'user_fixed', 'ontology', 'template', 'tdb', 'assumption'].includes(String(row.provenance_kind))
      || !ids(row.claim_ids, 256) || row.claim_ids.some(id => !claimIds.has(id))
      || !ids(row.source_ids, 32) || row.source_ids.some(id => !sourceIds.has(id))
      || !(row.unit === null || text(row.unit, 64))) throw new Error('Invalid research parameter review.');
    parameters.add(row.input_name);
  }
  return value as unknown as ResearchEvidenceResponse;
}

export async function getResearchEvidence(sessionId: string, messageId: string, signal?: AbortSignal): Promise<ResearchEvidenceResponse> {
  return parseResearchEvidence(await apiRequest<unknown>(`/api/v1/chat-sessions/${encodePathSegment(sessionId)}/messages/${encodePathSegment(messageId)}/research-evidence`, {
    signal, cache: 'no-store', timeoutMs: 60_000,
  }));
}

export function parseResearchEvidenceReceipt(value: unknown): ResearchEvidenceReceipt | undefined {
  return isResearchRecord(value) && value.status === 'recorded' ? { status: 'recorded' } : undefined;
}
