import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup } from '@testing-library/react';
import { apiRequest, authFetch } from '@/lib/apiClient';
import { notifyAuthSessionChanged } from '@/lib/authSessionEvents';
import {
  createQualityAssessment,
  downloadQualityText,
  getQualityAssessment,
  listQualityAssessments,
} from '@/lib/api/resultQualityAssessments';
import { readCriteria } from '@/components/simulation/archive/RunQualityCriteria';
import type { ResultRenderedFrame } from '@/lib/api/resultAnalysis';

vi.mock('@/lib/apiClient', async (orig) => ({
  ...(await orig<typeof import('@/lib/apiClient')>()),
  apiRequest: vi.fn(),
  authFetch: vi.fn(),
}));
vi.mock('@/components/providers/LanguageProvider', () => ({ useOptionalLanguage: () => ({ language: 'ko' }) }));
const api = vi.mocked(apiRequest),
  fetchText = vi.mocked(authFetch);
const target = { sessionId: 'session-A', resultId: 'result-A' };
function detail(result = target, id = 'assessment-1') {
  return {
    ...result,
    assessmentId: id,
    createdAt: '2026-12-08T05:02:45Z',
    status: 'suspect',
    policyVersion: '1.0',
    goal: 'review',
    criteria: {},
    coverage: { saved_rows: 4 },
    assessedCodes: ['A10'],
    summaryText: '원본 행의 변화가 목표를 초과했습니다.',
    source: { job_id: 'job-A', result_id: result.resultId, input_sha256: null, csv_sha256: null },
    findings: [{ code: 'A10', status: 'suspect', summary: '인접 행의 최대 변화', evidence: ['/evidence/0'] }],
    evidence: [{ max_adjacent_change: 0.72 }],
    comparison: null,
    localReview: null,
  };
}
const data = detail();
const frame: ResultRenderedFrame = {
  resultId: target.resultId,
  fieldName: 'PHI',
  component: 'scalar',
  arrayAssociation: 'point',
  outputTimestep: 4,
  contentVersion: 'a'.repeat(64),
  physicalTime: 0.01,
  sourceKind: 'original',
};
const signal = () => new AbortController().signal;
beforeEach(() => {
  vi.resetAllMocks();
  notifyAuthSessionChanged();
});
afterEach(cleanup);

describe('assessment contracts', () => {
  it('sends only explicit criteria and original frame identity with run scope', async () => {
    api.mockResolvedValue({ ...data, criteria: { max_step_change: 0.25 } });
    await createQualityAssessment(target, 'review', null, signal(), [frame], { max_step_change: 0.25 });
    const [path, options] = api.mock.calls[0];
    expect(path).toBe('/api/v1/results/result-A/quality-assessments?sessionId=session-A');
    expect(JSON.parse(options.body as string)).toEqual({
      goal: 'review',
      criteria: { max_step_change: 0.25 },
      frames: [
        {
          resultId: target.resultId,
          fieldName: 'PHI',
          component: 'scalar',
          arrayAssociation: 'point',
          outputTimestep: 4,
          expectedContentVersion: frame.contentVersion,
          expectedPhysicalTime: 0.01,
        },
      ],
    });
    expect(options.method).toBe('POST');
  });
  it('rejects cross-run history, detail, evidence pointers and missing requested comparison', async () => {
    api
      .mockResolvedValueOnce({ items: [{ ...data, resultId: 'result-B' }] })
      .mockResolvedValueOnce({ ...data, assessmentId: 'different' })
      .mockResolvedValueOnce({ ...data, source: { ...data.source, result_id: 'different' } })
      .mockResolvedValueOnce({ ...data, findings: [{ ...data.findings[0], evidence: ['/evidence/1'] }] })
      .mockResolvedValueOnce(data);
    await expect(listQualityAssessments(target, signal())).rejects.toThrow();
    const ref = { ...target, assessmentId: data.assessmentId };
    for (let i = 0; i < 3; i++) await expect(getQualityAssessment(ref, signal())).rejects.toThrow();
    await expect(
      createQualityAssessment(target, 'review', { ...ref, resultId: 'result-B' }, signal())
    ).rejects.toThrow();
    await expect(
      createQualityAssessment(target, 'review', null, signal(), [{ ...frame, resultId: 'result-B' }])
    ).rejects.toThrow();
    expect(api).toHaveBeenCalledTimes(5);
  });
  it('exports selected report and rejects an HTML response', async () => {
    fetchText
      .mockResolvedValueOnce(new Response('ok', { headers: { 'content-type': 'text/plain; charset=utf-8' } }))
      .mockResolvedValueOnce(new Response('wrong', { headers: { 'content-type': 'text/html' } }));
    const ref = { ...target, assessmentId: data.assessmentId };
    expect((await downloadQualityText(ref, signal())).size).toBe(2);
    expect(fetchText.mock.calls[0][0]).toBe(
      '/api/v1/results/result-A/quality-assessments/assessment-1/text?sessionId=session-A'
    );
    await expect(downloadQualityText(ref, signal())).rejects.toThrow();
  });
  it('uses only researcher-set numerical criteria, respecting zero and phase order', () => {
    expect(
      readCriteria(
        { 'liquid_max.value': '0', 'growth.start_s': '', 'phase_order.value': 'LIQUID, FCC_A1' },
        'review',
        false
      )
    ).toEqual({ phase_order: ['LIQUID', 'FCC_A1'] });
    expect(readCriteria({ 'liquid_max.value': '0' }, 'complete_solidification', true)).toEqual({
      liquid_max: 0,
    });
    expect(() => readCriteria({ 'interface.axis': 'x' }, 'review', false)).toThrow();
    expect(() => readCriteria({ 'max_step_change.value': '1.2' }, 'review', true)).toThrow();
    expect(() => readCriteria({ 'phase_order.value': 'FCC_A1,FCC_A1' }, 'review', false)).toThrow();
    expect(() =>
      readCriteria(
        {
          'growth.phase': 'FCC_A1',
          'growth.min_rate_per_s': '0',
          'growth.start_s': '1',
          'growth.end_s': '0.1',
        },
        'review',
        false
      )
    ).toThrow();
  });
});

// 자동 보고서로 교체한 UI 계약은 AutomaticRunQuality.test.tsx에서 검증한다.
