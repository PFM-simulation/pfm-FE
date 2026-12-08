import { apiRequest, authFetch, createApiErrorFromResponse } from '../apiClient';
import type { ResultRenderedFrame } from './resultAnalysis';
import { encodePathSegment, withQuery } from './http';

export interface QualityTarget {
  sessionId: string;
  resultId: string;
}
export type QualityGoal = 'review' | 'complete_solidification';
export type QualityStatus = 'normal' | 'transient' | 'suspect' | 'failed' | 'unable_to_evaluate';
export interface AssessmentRef extends QualityTarget {
  assessmentId: string;
}
export interface AssessmentSummary extends AssessmentRef {
  goal: QualityGoal;
  status: QualityStatus;
  policyVersion: string;
  createdAt: string;
}

export interface QualityFinding {
  code: string;
  status: string;
  summary: string;
  evidence: string[];
}
export interface Assessment extends AssessmentSummary {
  summaryText: string;
  findings: QualityFinding[];
  evidence: Record<string, unknown>[];
  comparison: {
    relationship: 'manual' | 'approved_input_match';
    samePolicyAndGoal: boolean;
    changes: { code: string; before: string; after: string }[];
    measurements?: {
      metric: string;
      phase: string;
      timeSeconds: number | number[];
      unit: string;
      before: number;
      after: number;
      delta: number;
    }[];
    baselineAssessmentId: string;
    baselineResultId: string;
    baselineSessionId: string;
    approvalMessageId: string | null;
  } | null;
  source: Record<string, unknown>;
  coverage: Record<string, unknown>;
  termination?: Record<string, unknown>;
  inputBinding?: Record<string, unknown>;
  assessedCodes: string[];
  sourceLimit?: string;
  sourceGap?: Record<string, unknown>;
  unassessedCsvSha256?: string;
  criteria: Record<string, unknown>;
  localReview?: Record<string, unknown>;
}

const statuses = new Set<QualityStatus>(['normal', 'transient', 'suspect', 'failed', 'unable_to_evaluate']);
const isRecord = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v);
const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;

function invalid(): never {
  throw new Error('평가 기록과 요청한 결과를 확인해 주세요.');
}

function readSummary(value: unknown, target: QualityTarget): AssessmentSummary {
  if (
    !isRecord(value) ||
    value.sessionId !== target.sessionId ||
    value.resultId !== target.resultId ||
    !isText(value.assessmentId) ||
    !isText(value.policyVersion) ||
    !isText(value.createdAt) ||
    !Number.isFinite(Date.parse(value.createdAt)) ||
    !statuses.has(value.status as QualityStatus) ||
    (value.goal !== 'review' && value.goal !== 'complete_solidification')
  )
    invalid();
  return {
    ...target,
    assessmentId: value.assessmentId,
    goal: value.goal,
    status: value.status as QualityStatus,
    policyVersion: value.policyVersion,
    createdAt: value.createdAt,
  };
}

function readAssessment(value: unknown, target: QualityTarget, assessmentId?: string): Assessment {
  const summary = readSummary(value, target);
  if (
    !isRecord(value) ||
    (assessmentId && summary.assessmentId !== assessmentId) ||
    !isText(value.summaryText) ||
    !Array.isArray(value.findings) ||
    !Array.isArray(value.evidence) ||
    !value.evidence.every(isRecord) ||
    (value.comparison !== null && !isRecord(value.comparison))
  )
    invalid();
  const findings = value.findings.map((item) => {
    if (
      !isRecord(item) ||
      !isText(item.code) ||
      !statuses.has(item.status as QualityStatus) ||
      !isText(item.summary) ||
      !Array.isArray(item.evidence) ||
      !item.evidence.every((ref) => {
        const match = typeof ref === 'string' && /^\/evidence\/(0|[1-9]\d*)$/.exec(ref);
        return match && Number(match[1]) < (value.evidence as unknown[]).length;
      })
    )
      invalid();
    return {
      code: item.code,
      status: item.status as QualityStatus,
      summary: item.summary,
      evidence: item.evidence,
    };
  });
  const comparison = value.comparison;
  if (
    isRecord(comparison) &&
    (!['manual', 'approved_input_match'].includes(String(comparison.relationship)) ||
      !isText(comparison.baselineAssessmentId) ||
      !isText(comparison.baselineResultId) ||
      !isText(comparison.baselineSessionId) ||
      typeof comparison.samePolicyAndGoal !== 'boolean' ||
      (comparison.measurements !== undefined &&
        (!Array.isArray(comparison.measurements) ||
          !comparison.measurements.every(
            (m) =>
              isRecord(m) &&
              isText(m.metric) &&
              isText(m.phase) &&
              isText(m.unit) &&
              [m.before, m.after, m.delta].every(Number.isFinite) &&
              (Number.isFinite(m.timeSeconds) ||
                (Array.isArray(m.timeSeconds) &&
                  m.timeSeconds.length === 2 &&
                  m.timeSeconds.every(Number.isFinite)))
          ))) ||
      !Array.isArray(comparison.changes) ||
      !comparison.changes.every(
        (change) =>
          isRecord(change) &&
          isText(change.code) &&
          statuses.has(change.before as QualityStatus) &&
          statuses.has(change.after as QualityStatus)
      ))
  )
    invalid();
  if (
    !isRecord(value.source) ||
    value.source.result_id !== target.resultId ||
    !isText(value.source.job_id) ||
    !isRecord(value.coverage) ||
    !Array.isArray(value.assessedCodes) ||
    !value.assessedCodes.every(isText)
  )
    invalid();
  return {
    ...summary,
    sourceGap:
      isRecord(value.sourceGap) &&
      value.sourceGap.resultId === target.resultId &&
      value.sourceGap.jobId === value.source.job_id
        ? value.sourceGap
        : undefined,
    sourceLimit: isText(value.sourceLimit) ? value.sourceLimit : undefined,
    unassessedCsvSha256: isText(value.unassessedCsvSha256) ? value.unassessedCsvSha256 : undefined,
    coverage: value.coverage,
    termination: isRecord(value.termination) ? value.termination : undefined,
    inputBinding: isRecord(value.inputBinding) ? value.inputBinding : undefined,
    assessedCodes: value.assessedCodes,
    criteria: isRecord(value.criteria) ? value.criteria : {},
    source: isRecord(value.source) ? value.source : {},
    localReview: isRecord(value.localReview) ? value.localReview : undefined,
    summaryText: value.summaryText,
    findings,
    evidence: value.evidence,
    comparison: value.comparison as Assessment['comparison'],
  };
}

function path(target: QualityTarget, assessmentId?: string, text = false) {
  let base = `/api/v1/results/${encodePathSegment(target.resultId)}/quality-assessments`;
  if (assessmentId) base += `/${encodePathSegment(assessmentId)}`;
  if (text) base += '/text';
  return withQuery(base, { sessionId: target.sessionId });
}

export const QUALITY_PAGE_SIZE = 25;
export const MAX_QUALITY_FRAMES = 16;
export async function listQualityAssessments(target: QualityTarget, signal: AbortSignal, offset = 0) {
  const response = await apiRequest(path(target) + `&limit=${QUALITY_PAGE_SIZE}&offset=${offset}`, {
    signal,
    cache: 'no-store',
  });
  if (!isRecord(response) || !Array.isArray(response.items)) invalid();
  const archived = response.archivedAssessment;
  let archivedAssessment: Assessment | null = null;
  if (archived != null) {
    if (!isRecord(archived) || !isText(archived.resultId) || !isText(archived.sessionId)) invalid();
    archivedAssessment = readAssessment(archived, {
      resultId: archived.resultId,
      sessionId: archived.sessionId,
    });
  }
  return { items: response.items.map((item) => readSummary(item, target)), archivedAssessment };
}

export async function getQualityAssessment(target: AssessmentRef, signal: AbortSignal) {
  return readAssessment(
    await apiRequest(path(target, target.assessmentId), { signal, cache: 'no-store' }),
    target,
    target.assessmentId
  );
}

export async function createQualityAssessment(
  target: QualityTarget,
  goal: QualityGoal,
  baseline: AssessmentRef | null,
  signal: AbortSignal,
  frames: ResultRenderedFrame[] = [],
  criteria: Record<string, unknown> = {}
) {
  if (
    frames.length > MAX_QUALITY_FRAMES ||
    frames.some((frame) => frame.resultId !== target.resultId || frame.sourceKind !== 'original')
  )
    invalid();
  const references = frames.map((frame) => ({
    resultId: target.resultId,
    fieldName: frame.fieldName,
    arrayAssociation: frame.arrayAssociation,
    component: frame.component,
    outputTimestep: frame.outputTimestep,
    expectedContentVersion: frame.contentVersion,
    expectedPhysicalTime: frame.physicalTime,
  }));
  const body = {
    goal,
    ...(Object.keys(criteria).length ? { criteria } : {}),
    ...(references.length ? { frames: references } : {}),
    ...(baseline
      ? {
          baselineResultId: baseline.resultId,
          baselineSessionId: baseline.sessionId,
          baselineAssessmentId: baseline.assessmentId,
        }
      : {}),
  };
  const created = readAssessment(
    await apiRequest(path(target), { method: 'POST', body: JSON.stringify(body), signal }),
    target
  );
  if (
    created.goal !== goal ||
    (baseline
      ? created.comparison?.baselineAssessmentId !== baseline.assessmentId ||
        created.comparison.baselineResultId !== baseline.resultId ||
        created.comparison.baselineSessionId !== baseline.sessionId
      : created.comparison !== null)
  )
    invalid();
  return created;
}

export async function downloadQualityText(target: AssessmentRef, signal: AbortSignal): Promise<Blob> {
  const res = await authFetch(path(target, target.assessmentId, true), { signal, cache: 'no-store' });
  if (!res.ok) throw await createApiErrorFromResponse(res);
  if (res.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'text/plain') invalid();
  return res.blob();
}
