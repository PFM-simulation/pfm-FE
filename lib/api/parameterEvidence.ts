import { apiRequest } from '../apiClient';
import { encodePathSegment } from './http';

export interface ReferenceSelection {
  schemaVersion: 1;
  referenceId: string;
  inputSha256: string;
  paperDoi: string;
}

export interface ParameterEvidenceReceipt { status: 'recorded' }
export type ParameterEvidenceSourceKind = 'reviewed_paper' | 'reference_input' | 'ontology' | 'template' | 'tdb' | 'assumption';
export interface ParameterEvidenceSource {
  id: string;
  kind: ParameterEvidenceSourceKind;
  label: string;
  doi?: string | null;
  url?: string | null;
  page?: number | null;
  pdfSha256?: string | null;
  inputSha256?: string | null;
}
export interface ParameterEvidenceRow {
  inputName: string;
  value: string;
  sourceIds: string[];
  unit: string | null;
  mappingNote: string;
}
export interface ParameterEvidenceEnvelope {
  schemaVersion: 1;
  selection: ReferenceSelection;
  sources: ParameterEvidenceSource[];
  parameters: ParameterEvidenceRow[];
  limitations: string[];
  parameterSnapshotSha256: string;
}
export interface ParameterEvidenceResponse {
  messageId: string;
  status: 'current' | 'stale' | 'unavailable' | 'legacy';
  message: string;
  evidenceId: string | null;
  recordedAt: string | null;
  applicationStatus: 'draft' | 'saved' | null;
  evidence: ParameterEvidenceEnvelope | null;
}

const HASH = /^[a-f0-9]{64}$/;
const KINDS = new Set(['reviewed_paper', 'reference_input', 'ontology', 'template', 'tdb', 'assumption']);
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown): value is string => typeof value === 'string' && value.length > 0;
const nullableText = (value: unknown): boolean => value == null || typeof value === 'string';

/** Only transport-safe publication links are rendered; provenance decisions stay on the server. */
function safeUrl(value: unknown): boolean {
  if (value == null) return true;
  if (!text(value)) return false;
  try {
    const parsed = new URL(value);
    return ['https:', 'http:'].includes(parsed.protocol) && !parsed.username && !parsed.password;
  } catch { return false; }
}

function validEnvelope(value: unknown): value is ParameterEvidenceEnvelope {
  if (!record(value) || value.schemaVersion !== 1 || !record(value.selection)) return false;
  const selection = value.selection;
  if (selection.schemaVersion !== 1 || !text(selection.referenceId)
    || !text(selection.paperDoi) || !text(selection.inputSha256) || !HASH.test(selection.inputSha256)
    || !text(value.parameterSnapshotSha256) || !HASH.test(value.parameterSnapshotSha256)) return false;
  if (!Array.isArray(value.sources) || !value.sources.length || value.sources.length > 32) return false;
  const ids = new Set<string>();
  for (const source of value.sources) {
    if (!record(source) || !text(source.id) || ids.has(source.id) || !KINDS.has(String(source.kind))
      || !text(source.label) || !nullableText(source.doi) || !safeUrl(source.url)
      || (source.page != null && (!Number.isInteger(source.page) || Number(source.page) < 1))
      || [source.inputSha256, source.pdfSha256].some(hash => hash != null && (!text(hash) || !HASH.test(hash)))) return false;
    ids.add(source.id);
  }
  if (!Array.isArray(value.parameters) || !value.parameters.length || value.parameters.length > 1024) return false;
  const names = new Set<string>();
  for (const row of value.parameters) {
    if (!record(row) || !text(row.inputName) || names.has(row.inputName) || typeof row.value !== 'string'
      || !Array.isArray(row.sourceIds) || !row.sourceIds.length || row.sourceIds.length > 32
      || row.sourceIds.some(id => !text(id) || !ids.has(id))
      || !(row.unit === null || typeof row.unit === 'string') || typeof row.mappingNote !== 'string') return false;
    names.add(row.inputName);
  }
  return Array.isArray(value.limitations) && value.limitations.length <= 30 && value.limitations.every(item => typeof item === 'string');
}

/** Validate the read-only DTO before displaying it. No values or sources are inferred from prose. */
export function parseParameterEvidence(value: unknown, messageId: string): ParameterEvidenceResponse {
  if (!record(value) || value.messageId !== messageId || typeof value.message !== 'string'
    || !['current', 'stale', 'unavailable', 'legacy'].includes(String(value.status))
    || !(value.evidenceId === null || (text(value.evidenceId) && HASH.test(value.evidenceId)))
    || !(value.recordedAt === null || (text(value.recordedAt) && Number.isFinite(Date.parse(value.recordedAt))))
    || ![null, 'draft', 'saved'].includes(value.applicationStatus as string | null)) {
    throw new Error('Invalid parameter evidence response.');
  }
  const visible = value.status === 'current' || value.status === 'stale';
  if (visible ? !validEnvelope(value.evidence) : value.evidence !== null) {
    throw new Error('Invalid parameter evidence binding.');
  }
  return value as unknown as ParameterEvidenceResponse;
}

export async function getParameterEvidence(sessionId: string, messageId: string, signal?: AbortSignal): Promise<ParameterEvidenceResponse> {
  const value = await apiRequest<unknown>(`/api/v1/chat-sessions/${encodePathSegment(sessionId)}/messages/${encodePathSegment(messageId)}/parameter-evidence`, {
    signal, cache: 'no-store', timeoutMs: 60_000,
  });
  return parseParameterEvidence(value, messageId);
}

/** An absent/unknown optional receipt must not hide the assistant answer. */
export function parseParameterEvidenceReceipt(value: unknown): ParameterEvidenceReceipt | undefined {
  return record(value) && value.status === 'recorded' ? { status: 'recorded' } : undefined;
}
