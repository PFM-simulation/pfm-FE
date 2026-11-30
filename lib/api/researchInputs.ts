import { apiRequest } from '../apiClient';
import { encodePathSegment } from './http';

export const RESEARCH_INPUT_MAX_BYTES = 128 * 1024;
export interface ResearchSelection {
  analysisId: string;
  contentSha256: string;
  caseId: string;
  claimIds: string[];
}
export interface ResearchInputSummary {
  analysisId: string;
  contentSha256: string;
  analysisVersion: string;
  sourcesCount: number;
  casesCount: number;
  claimsCount: number;
  createdAt: string;
}
export interface ResearchSource {
  source_id: string;
  title: string;
  doi?: string;
  url?: string;
  document_sha256?: string;
}
export interface ResearchCase {
  case_id: string;
  material_system: string;
  phenomenon: string;
  label: string;
  condition_summary: string;
}
export interface ResearchLocator {
  quote: string;
  page: number;
  section?: string;
  table?: string;
  figure?: string;
  span_id?: string;
}
export interface ResearchClaim {
  claim_id: string;
  source_id: string;
  case_id: string;
  parameter_id: string;
  component?: string;
  raw_value: string;
  raw_unit: string;
  normalized_value?: number | string;
  normalized_unit?: string;
  evidence: ResearchLocator;
  extraction_status: 'extracted' | 'imported' | 'manual';
  review_status: 'unreviewed' | 'user_reviewed';
  value_kind: 'reported' | 'assumption';
}
export interface ResearchInputPackage {
  schema_version: 'pfm.research_evidence.v1';
  analysis_id: string;
  analysis_version: string;
  sources: ResearchSource[];
  cases: ResearchCase[];
  claims: ResearchClaim[];
}
export interface ResearchInputDetail { summary: ResearchInputSummary; package: ResearchInputPackage }

export const isResearchRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const boundedText = (value: unknown, maximum = 128): value is string =>
  typeof value === 'string' && value.trim().length > 0 && value.length <= maximum;
export const isResearchHash = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const optionalText = (value: unknown, maximum: number): boolean => value === undefined || boundedText(value, maximum);
const boundedArray = (value: unknown, maximum: number): value is unknown[] => Array.isArray(value) && value.length > 0 && value.length <= maximum;

/** Validate display-safe structure only. Scientific acceptance belongs to the Agent. */
export function parseResearchInputPackage(value: unknown): ResearchInputPackage {
  if (!isResearchRecord(value) || value.schema_version !== 'pfm.research_evidence.v1'
    || !boundedText(value.analysis_id) || !boundedText(value.analysis_version)
    || !boundedArray(value.sources, 32) || !boundedArray(value.cases, 32) || !boundedArray(value.claims, 256)) {
    throw new Error('Invalid research input package.');
  }
  const sources = new Set<string>();
  for (const source of value.sources) {
    if (!isResearchRecord(source) || !boundedText(source.source_id) || sources.has(source.source_id)
      || !boundedText(source.title, 512) || !optionalText(source.doi, 256)
      || (source.document_sha256 !== undefined && !isResearchHash(source.document_sha256))) throw new Error('Invalid research source.');
    if (source.url !== undefined) {
      if (!boundedText(source.url, 2048)) throw new Error('Invalid research source URL.');
      const url = new URL(source.url);
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Error('Invalid research source URL.');
    }
    sources.add(source.source_id);
  }
  const cases = new Set<string>();
  for (const item of value.cases) {
    if (!isResearchRecord(item) || !boundedText(item.case_id) || cases.has(item.case_id)
      || !boundedText(item.material_system, 64) || !boundedText(item.phenomenon)
      || !boundedText(item.label, 512) || !boundedText(item.condition_summary, 2048)) throw new Error('Invalid research case.');
    cases.add(item.case_id);
  }
  const claims = new Set<string>();
  for (const claim of value.claims) {
    if (!isResearchRecord(claim) || !boundedText(claim.claim_id) || claims.has(claim.claim_id)
      || !boundedText(claim.source_id) || !sources.has(claim.source_id)
      || !boundedText(claim.case_id) || !cases.has(claim.case_id)
      || !boundedText(claim.parameter_id) || !optionalText(claim.component, 4)
      || !boundedText(claim.raw_value, 256) || !boundedText(claim.raw_unit, 64)
      || !optionalText(claim.normalized_unit, 64)
      || (claim.normalized_value !== undefined && !(boundedText(claim.normalized_value, 256) || (typeof claim.normalized_value === 'number' && Number.isFinite(claim.normalized_value))))
      || !['extracted', 'imported', 'manual'].includes(String(claim.extraction_status))
      || !['unreviewed', 'user_reviewed'].includes(String(claim.review_status))
      || !['reported', 'assumption'].includes(String(claim.value_kind))) throw new Error('Invalid research claim.');
    const locator = claim.evidence;
    if (!isResearchRecord(locator) || !boundedText(locator.quote, 4096)
      || !Number.isInteger(locator.page) || Number(locator.page) < 1 || Number(locator.page) > 100000
      || !optionalText(locator.section, 512) || !optionalText(locator.table, 128)
      || !optionalText(locator.figure, 128) || !optionalText(locator.span_id, 128)) throw new Error('Invalid research locator.');
    claims.add(claim.claim_id);
  }
  return value as unknown as ResearchInputPackage;
}

export function parseResearchInputSummary(value: unknown): ResearchInputSummary {
  if (!isResearchRecord(value) || !boundedText(value.analysisId) || !isResearchHash(value.contentSha256)
    || !boundedText(value.analysisVersion) || !boundedText(value.createdAt, 64) || !Number.isFinite(Date.parse(value.createdAt))
    || ![value.sourcesCount, value.casesCount, value.claimsCount].every(item => Number.isInteger(item) && Number(item) > 0)
    || Number(value.sourcesCount) > 32 || Number(value.casesCount) > 32 || Number(value.claimsCount) > 256) throw new Error('Invalid research input summary.');
  return value as unknown as ResearchInputSummary;
}

const inputPath = (sessionId: string): string => `/api/v1/chat-sessions/${encodePathSegment(sessionId)}/research-inputs`;

export async function listResearchInputs(sessionId: string, signal?: AbortSignal): Promise<ResearchInputSummary[]> {
  const response = await apiRequest<unknown>(inputPath(sessionId), { signal, cache: 'no-store', timeoutMs: 60_000 });
  if (!isResearchRecord(response) || !Array.isArray(response.items) || response.items.length > 32) throw new Error('Invalid research input list.');
  const items = response.items.map(parseResearchInputSummary);
  if (new Set(items.map(item => item.analysisId)).size !== items.length) throw new Error('Duplicate research input identity.');
  return items;
}

export async function getResearchInput(sessionId: string, analysisId: string, signal?: AbortSignal): Promise<ResearchInputDetail> {
  const response = await apiRequest<unknown>(`${inputPath(sessionId)}/${encodePathSegment(analysisId)}`, { signal, cache: 'no-store', timeoutMs: 60_000 });
  if (!isResearchRecord(response)) throw new Error('Invalid research input detail.');
  const summary = parseResearchInputSummary(response.summary);
  const packet = parseResearchInputPackage(response.package);
  if (summary.analysisId !== analysisId || packet.analysis_id !== analysisId || packet.analysis_version !== summary.analysisVersion
    || packet.sources.length !== summary.sourcesCount || packet.cases.length !== summary.casesCount || packet.claims.length !== summary.claimsCount) throw new Error('Research input identity mismatch.');
  return { summary, package: packet };
}

/** A source-aware preflight prevents an older API from silently treating this as ordinary chat. */
export async function verifyResearchSelection(sessionId: string, selection: ResearchSelection, signal?: AbortSignal): Promise<void> {
  if (!boundedText(selection.analysisId) || !isResearchHash(selection.contentSha256) || !boundedText(selection.caseId)
    || !boundedArray(selection.claimIds, 256) || selection.claimIds.some(id => !boundedText(id))
    || new Set(selection.claimIds).size !== selection.claimIds.length) throw new Error('Invalid research selection.');
  const detail = await getResearchInput(sessionId, selection.analysisId, signal);
  const claims = new Set(detail.package.claims.filter(claim => claim.case_id === selection.caseId).map(claim => claim.claim_id));
  if (detail.summary.contentSha256 !== selection.contentSha256 || !detail.package.cases.some(item => item.case_id === selection.caseId)
    || selection.claimIds.some(id => !claims.has(id))) throw new Error('Research selection no longer matches the imported source.');
}

export class ResearchFileError extends Error {
  constructor(readonly kind: 'format' | 'size') {
    super(kind === 'size' ? 'Research JSON must fit within 128 KiB.' : 'Unsupported research JSON format.');
  }
}

/** External analyses acquire a canonical identity on the server. */
function expectedImportId(content: string): string | undefined {
  try {
    const value: unknown = JSON.parse(content);
    if (isResearchRecord(value) && value.schema_version === '1.0'
      && isResearchRecord(value.paper) && Array.isArray(value.alloys) && Array.isArray(value.extracted_values)) {
      return undefined;
    }
    return parseResearchInputPackage(value).analysis_id;
  } catch {
    throw new ResearchFileError('format');
  }
}

/** Only the authenticated session receives the original bounded JSON text. */
export async function importResearchInput(sessionId: string, file: File, signal?: AbortSignal): Promise<ResearchInputSummary> {
  if (!file.size || file.size > RESEARCH_INPUT_MAX_BYTES) throw new ResearchFileError('size');
  const content = await file.text();
  if (new TextEncoder().encode(content).length > RESEARCH_INPUT_MAX_BYTES) throw new ResearchFileError('size');
  const expectedId = expectedImportId(content);
  if (signal?.aborted) throw new DOMException('Request cancelled.', 'AbortError');
  const summary = parseResearchInputSummary(await apiRequest<unknown>(inputPath(sessionId), {
    method: 'POST', body: content, signal, timeoutMs: 60_000,
  }));
  if (expectedId !== undefined && summary.analysisId !== expectedId) throw new Error('Imported research input identity mismatch.');
  return summary;
}
