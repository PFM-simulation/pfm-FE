import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { apiRequest, authFetch } from '@/lib/apiClient';
import { notifyAuthSessionChanged } from '@/lib/authSessionEvents';
import {
  createQualityAssessment,
  downloadQualityText,
  getQualityAssessment,
  listQualityAssessments,
} from '@/lib/api/resultQualityAssessments';
import { readCriteria } from '@/components/simulation/archive/RunQualityCriteria';
import { RunQualityDialog } from '@/components/simulation/archive/RunQualityDialog';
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

describe('run quality dialog', () => {
  const open = () => fireEvent.click(screen.getByRole('button', { name: '실행 품질 평가' }));
  it('opens read-only, persists only on click, exposes evidence and prepares an unsent draft', async () => {
    const draft = vi.fn(() => true);
    api
      .mockResolvedValueOnce({ items: [] })
      .mockResolvedValueOnce(data)
      .mockResolvedValueOnce({ items: [data] });
    render(<RunQualityDialog {...target} getFrames={() => [frame]} prepareDraft={draft} />);
    open();
    await screen.findByText('아직 이 결과에 저장된 평가가 없습니다.');
    expect(api).toHaveBeenCalledTimes(1);
    expect(api.mock.calls[0][1]?.method).toBeUndefined();
    fireEvent.click(screen.getByRole('checkbox', { name: /PyCalphad/ }));
    fireEvent.click(screen.getByRole('button', { name: '새 평가 저장' }));
    await screen.findByText(data.summaryText);
    fireEvent.click(screen.getByText('원본 및 측정 근거', { exact: false }));
    expect(screen.getAllByText('0.72').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: '다음 조건 초안 요청 준비' }));
    await waitFor(() =>
      expect(draft).toHaveBeenCalledWith(expect.objectContaining({ assessmentId: data.assessmentId }))
    );
    expect(api.mock.calls.filter(([, o]) => o?.method === 'POST')).toHaveLength(1);
  });
  it('shows a restored report as read-only history of the original and exposes no follow-up actions', async () => {
    api.mockResolvedValueOnce({ items: [], archivedAssessment: data });
    render(<RunQualityDialog sessionId="restore-session" resultId="restored-result" />);
    open();
    fireEvent.click(await screen.findByText('복원한 아카이브의 원본 평가'));
    expect(screen.getByText(data.summaryText)).toBeTruthy();
    expect(screen.queryByRole('button', { name: '비교 기준으로 선택' })).toBeNull();
    expect(screen.queryByRole('button', { name: '다음 조건 초안 요청 준비' })).toBeNull();
    expect(screen.queryByRole('button', { name: '평가 TXT 받기' })).toBeNull();
    expect(api).toHaveBeenCalledTimes(1);
  });
  it('discards a response that arrives after account replacement', async () => {
    let resolve: (v: unknown) => void;
    api.mockImplementationOnce(
      () =>
        new Promise((done) => {
          resolve = done;
        })
    );
    render(<RunQualityDialog {...target} />);
    open();
    const original = api.mock.calls[0][1].signal;
    act(() => notifyAuthSessionChanged());
    expect(original.aborted).toBe(true);
    await act(async () => {
      resolve({ items: [data] });
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(api).toHaveBeenCalledTimes(1);
  });
  it('displays matched-unit measurements and the recorded termination from a stored report', async () => {
    const report = {
      ...data,
      termination: { recordedStopReason: 'time limit' },
      comparison: {
        relationship: 'manual',
        samePolicyAndGoal: true,
        baselineAssessmentId: 'base',
        baselineSessionId: 'old-session',
        baselineResultId: 'old-result',
        approvalMessageId: null,
        changes: [],
        measurements: [
          {
            metric: 'fraction',
            phase: 'LIQUID',
            timeSeconds: 0.75,
            unit: 'fraction',
            before: 0.03,
            after: 0.02,
            delta: -0.01,
          },
        ],
      },
    };
    api.mockResolvedValueOnce({ items: [data] }).mockResolvedValueOnce(report);
    render(<RunQualityDialog {...target} />);
    open();
    await screen.findByText(data.summaryText);
    expect(screen.getByRole('table', { name: '같은 시점의 측정값' })).toBeTruthy();
    expect(screen.getByRole('cell', { name: '-0.01' })).toBeTruthy();
    expect(screen.getByText('time limit')).toBeTruthy();
  });
  it('carries the manually pinned baseline to a distinct run only within the same auth epoch', async () => {
    api.mockResolvedValueOnce({ items: [data] }).mockResolvedValueOnce(data);
    const r = render(<RunQualityDialog {...target} />);
    open();
    await screen.findByText(data.summaryText);
    fireEvent.click(screen.getByRole('button', { name: '비교 기준으로 선택' }));
    expect(screen.getByText('선택한 비교 기준', { exact: false })).toBeTruthy();
    r.unmount();
    const other = { sessionId: 'session-B', resultId: 'result-B' };
    api.mockResolvedValueOnce({ items: [] }).mockResolvedValueOnce({
      ...detail(other),
      comparison: {
        relationship: 'manual',
        baselineAssessmentId: data.assessmentId,
        baselineSessionId: target.sessionId,
        baselineResultId: target.resultId,
        approvalMessageId: null,
        samePolicyAndGoal: false,
        changes: [],
      },
    });
    render(<RunQualityDialog {...other} />);
    open();
    await screen.findByText('아직 이 결과에 저장된 평가가 없습니다.');
    fireEvent.click(screen.getByRole('checkbox', { name: /PyCalphad/ }));
    fireEvent.click(screen.getByRole('button', { name: '새 평가 저장' }));
    await screen.findByText('목표·정량 기준 또는 정책 버전이 달라 원본 평가를 각각 검토해야 합니다.');
    const sent = JSON.parse(api.mock.calls.at(-1)[1].body as string);
    expect(sent).toMatchObject({
      baselineSessionId: target.sessionId,
      baselineAssessmentId: data.assessmentId,
      baselineResultId: target.resultId,
    });
    act(() => notifyAuthSessionChanged());
    expect(screen.queryByRole('dialog')).toBeNull();
    api.mockResolvedValueOnce({ items: [] });
    open();
    await screen.findByText('아직 이 결과에 저장된 평가가 없습니다.');
    expect(screen.queryByText('선택한 비교 기준', { exact: false })).toBeNull();
  });
});
