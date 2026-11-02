import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { ExperimentComparisonReport } from '@/components/simulation/comparison/ExperimentComparisonReport';
import type { ResultComparison } from '@/lib/api/resultComparison';
import reports from './fixtures/experiment-comparison.json';
import metrics from './fixtures/research-metrics.json';

afterEach(cleanup);

function reportWithMetrics(available = true): ResultComparison {
  const execution = { resultId: 'result-a', jobId: 'job-a', simulationId: 'simulation-a', title: 'A', submittedAt: '2026-10-26T00:00:00Z',
    inputSnapshot: { source: 'unavailable' as const, metadata: {}, parameters: {}, ambiguousInputNames: [] } };
  return {
    schemaVersion: 'pfm.result_comparison.v1', readOnly: true, before: execution,
    after: { ...execution, resultId: 'result-b', jobId: 'job-b' }, inputDifferences: [], report: structuredClone(reports.time_mismatch),
    researchMetrics: {
      before: structuredClone(available ? metrics.available : metrics.unavailable),
      after: { ...structuredClone(metrics.available), target: { ...metrics.available.target, result_id: 'result-b', job_id: 'job-b', physical_time_seconds: 0.5 } },
      comparison: { status: 'unavailable', mode: 'independent_experiments', elapsed_seconds: null, reasons: ['PHYSICAL_TIME_MISMATCH'], delta: [] },
    },
  } as unknown as ResultComparison;
}

it('shows solver lattice phase values, including a measured zero, with explicit denominator and closure', () => {
  render(<ExperimentComparisonReport result={reportWithMetrics()} />);
  const section = screen.getByRole('region', { name: 'A 연구 지표' });
  expect(within(section).getByText(/솔버 격자 상분율/)).toBeTruthy();
  const phase = within(section).getByRole('row', { name: /AL13FE4/ });
  expect(within(phase).getByText('0', { exact: true })).toBeTruthy();
  expect(within(phase).getByText('임계값 초과 없음')).toBeTruthy();
  expect(within(section).getByText(/1,024/)).toBeTruthy();
  expect(within(section).getByText(/분율 합 검증/)).toBeTruthy();
  expect(section.textContent).not.toContain('%');
});

it('keeps unavailable metrics distinct from zero and leaves original scalar statistics visible', () => {
  render(<ExperimentComparisonReport result={reportWithMetrics(false)} />);
  const section = screen.getByRole('region', { name: 'A 연구 지표' });
  expect(within(section).queryByRole('table')).toBeNull();
  expect(within(section).getByText(/출력 생성 근거/)).toBeTruthy();
  expect(within(section).queryByText(/검증 범위는/)).toBeNull();
  expect(screen.getByRole('region', { name: '시뮬레이션 A 원본 통계' })).toBeTruthy();
});

it('preserves the old-server report and explains missing research metrics without inferring phase values', () => {
  const result = reportWithMetrics();
  delete (result as unknown as { researchMetrics?: unknown }).researchMetrics;
  render(<ExperimentComparisonReport result={result} />);
  expect(screen.getByText(/이 기록에는 연구 지표가 연결되어 있지 않습니다/)).toBeTruthy();
  expect(screen.queryByRole('region', { name: 'A 연구 지표' })).toBeNull();
  expect(screen.getByRole('region', { name: '시뮬레이션 A 원본 통계' })).toBeTruthy();
});

it('shows only the server supplied named-phase difference and keeps unaligned values separate', () => {
  const result = reportWithMetrics();
  const research = result.researchMetrics!;
  result.report = structuredClone(reports.aligned) as unknown as ResultComparison['report'];
  research.after.target.physical_time_seconds = 0.25;
  research.after.phase_fractions[0] = { ...research.after.phase_fractions[0], value: 0.5, above_threshold_count: 512 };
  research.after.phase_fractions[1] = { ...research.after.phase_fractions[1], value: 0.5, above_threshold_count: 512 };
  research.comparison = { status: 'available', mode: 'independent_experiments', elapsed_seconds: null, reasons: [],
    delta: [{ phase_name: 'FCC_A1', before: 0.25, after: 0.5, change: 0.25 }] };
  render(<ExperimentComparisonReport result={result} />);
  expect(screen.getByRole('region', { name: '상별 격자 평균 차이' }).textContent).toContain('차이 0.25');
  cleanup();
  result.report = structuredClone(reports.time_mismatch) as unknown as ResultComparison['report'];
  research.after.target.physical_time_seconds = 0.5;
  research.comparison = { status: 'unavailable', mode: 'independent_experiments', elapsed_seconds: null, reasons: ['PHYSICAL_TIME_MISMATCH'], delta: [] };
  render(<ExperimentComparisonReport result={result} />);
  expect(screen.queryByRole('region', { name: '상별 격자 평균 차이' })).toBeNull();
  expect(screen.getByRole('region', { name: 'A 연구 지표' })).toBeTruthy();
});

it('labels a temporal pair as two observed outputs with elapsed seconds, not a full history', () => {
  const result = reportWithMetrics();
  result.report.after.target.job_id = 'job-a';
  result.researchMetrics!.after.target.job_id = 'job-a';
  result.researchMetrics!.after.phase_fractions[0] = { ...result.researchMetrics!.after.phase_fractions[0], value: 0.5, above_threshold_count: 512 };
  result.researchMetrics!.after.phase_fractions[1] = { ...result.researchMetrics!.after.phase_fractions[1], value: 0.5, above_threshold_count: 512 };
  result.researchMetrics!.comparison = { status: 'available', mode: 'temporal_pair', elapsed_seconds: 0.25, reasons: [],
    delta: [{ phase_name: 'FCC_A1', before: 0.25, after: 0.5, change: 0.25 }] };
  render(<ExperimentComparisonReport result={result} />);
  expect(screen.getByText(/선택한 두 시점의 격자 평균 변화/)).toBeTruthy();
  expect(screen.getByText(/두 출력 사이 경과 시간: 0.25 s/)).toBeTruthy();
  expect(screen.getByText(/전체 시간 이력을 뜻하지 않습니다/)).toBeTruthy();
});

it.each(['target', 'nan', 'unknown_basis'])('keeps a malformed optional %s metric from becoming a measured value', bad => {
  const result = reportWithMetrics();
  const research = result.researchMetrics!.before;
  if (bad === 'target') research.target = { ...research.target, result_id: 'other-result' };
  else if (bad === 'nan') research.phase_fractions = [{ ...research.phase_fractions[0], value: NaN }];
  else Object.assign(research, { basis: 'volume_fraction' });
  render(<ExperimentComparisonReport result={result} />);
  expect(screen.queryByRole('region', { name: 'A 연구 지표' })).toBeNull();
  expect(screen.getByRole('region', { name: '시뮬레이션 A 원본 통계' })).toBeTruthy();
});

it('preserves the original histogram edges/counts and declared categorical IDs without phase-name inference', () => {
  const result = reportWithMetrics();
  result.report = reports.categorical as unknown as ResultComparison['report'];
  render(<ExperimentComparisonReport result={result} />);
  const source = screen.getByRole('region', { name: '시뮬레이션 A 원본 통계' });
  expect(within(source).getByText('식별번호별 원본 분포')).toBeTruthy();
  expect(within(source).getByText(/ID 3: 1개/)).toBeTruthy();
  expect(within(source).getByText(/식별번호를 상 이름이나 결정립으로 자동 해석하지 않습니다/)).toBeTruthy();
  cleanup();
  render(<ExperimentComparisonReport result={reportWithMetrics()} />);
  expect(screen.getAllByText(/히스토그램 · 12개 구간/)).toHaveLength(2);
  expect(screen.getAllByRole('cell', { name: '[1, 1.16667)' })).toHaveLength(2);
  expect(screen.getAllByText('원본 구간 경계·표본 수')).toHaveLength(2);
  expect(screen.getAllByText(/1.1666666666666665/)).toHaveLength(2);
});
