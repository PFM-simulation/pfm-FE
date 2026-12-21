import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { RunQualityPanel } from '@/components/simulation/run-quality/RunQualityPanel';
import { RunQualityBadge } from '@/components/simulation/run-quality/RunQualityBadge';
import { RunQualityReportDetails } from '@/components/simulation/run-quality/RunQualityReportDetails';
import { InterfaceThicknessPanel } from '@/components/simulation/interface-thickness/InterfaceThicknessPanel';
import { ExperimentQualityReports } from '@/components/pages/simulation/feedback/ExperimentQualityReports';
import { unsupportedGridMessage } from '@/components/simulation/run-quality/presentation';
import { useInterfaceThickness } from '@/components/simulation/interface-thickness/useInterfaceThickness';
import { useQualityBadge } from '@/components/simulation/run-quality/useQualityBadge';
import { useExperimentQuality } from '@/components/pages/simulation/feedback/useExperimentQuality';
import { normalizeInterfaceThicknessState } from '@/lib/api/interfaceThickness';
import { unsupportedGridState } from './fixtures/unsupportedGrid';
import fixture from './fixtures/experiment-quality-report.json';

vi.mock('@/components/simulation/interface-thickness/useInterfaceThickness', () => ({useInterfaceThickness: vi.fn()}));
vi.mock('@/components/simulation/run-quality/useQualityBadge', () => ({useQualityBadge: vi.fn()}));
vi.mock('@/components/pages/simulation/feedback/useExperimentQuality', () => ({useExperimentQuality: vi.fn()}));
vi.mock('@/components/simulation/run-quality/QualitySettingsForm', () => ({QualitySettingsForm: () => null}));

const start = vi.fn();
beforeEach(() => {
  vi.mocked(useInterfaceThickness).mockReturnValue({state: unsupportedGridState, error: null, isLoading: false,
    isSubmitting: false, graphUrl: null, downloading: null, unavailableMessage: null, start, refresh: vi.fn(), download: vi.fn()});
  vi.mocked(useQualityBadge).mockReturnValue({id: 'fixture', epoch: 0, state: unsupportedGridState, failed: false});
  vi.mocked(useExperimentQuality).mockReturnValue({data: {page: 1, size: 10, total: 1, items: [{
    jobId: 'fixture', resultId: 'fixture', title: '3D 출력 실행', status: 'failed', message: '분석 실패',
    updatedAt: fixture.updatedAt, hasGraph: false, analysis: unsupportedGridState,
  }]}, loading: false, error: null, supported: true, downloading: null, refresh: vi.fn(), download: vi.fn()});
});
afterEach(() => {cleanup(); vi.clearAllMocks();});

it('identifies only failed UNSUPPORTED_INPUT with a known grid restriction', () => {
  expect(unsupportedGridMessage(unsupportedGridState)).toContain('y축 격자가 1개인 2D x-z');
  expect(unsupportedGridMessage({...unsupportedGridState, errorMessage: 'rP2/rP2_00000000.pvtr: expected a 2D x-z grid (one y layer), got ny = 50'})).toContain('3D 출력');
  for (const value of [null, {...unsupportedGridState, status: 'completed' as const},
    {...unsupportedGridState, errorCode: 'ANALYSIS_FAILED'}, {...unsupportedGridState, errorMessage: null},
    {...unsupportedGridState, errorMessage: 'Unsupported BCTYPE: ADIABATIC_XY'},
    {...unsupportedGridState, errorMessage: 'Only ASCII DataArrays are supported'},
    {...unsupportedGridState, errorMessage: 'Invalid grain identifiers'}]) {
    expect(unsupportedGridMessage(value)).toBeNull();
  }
});

it.each([true, false])('shows the unsupported reason even with report presence=%s; keeps A2/A5 and avoids false normal metrics', withReport => {
  const state = {...unsupportedGridState, report: withReport ? unsupportedGridState.report : null};
  const original = JSON.stringify(state);
  render(<RunQualityReportDetails state={state} />);
  expect(screen.getByRole('heading', {name: 'A1 계면 품질 평가 불가'})).toBeTruthy();
  expect(screen.getByRole('alert').textContent).toContain('3D 출력은 지원하지 않습니다');
  expect(screen.getByText(/같은 출력으로 다시 분석해도/)).toBeTruthy();
  expect(screen.queryByText('발생 없음')).toBeNull();
  expect(screen.queryByText('최대 이상 계면 비율')).toBeNull();
  expect(screen.queryByRole('heading', {name: '응고 결과 확인'}) !== null).toBe(withReport);
  if (withReport) expect(screen.getByText(/최종 7.6%/)).toBeTruthy();
  expect(JSON.stringify(state)).toBe(original);
});

it('shows the concise list notice and detailed panel without starting or downloading automatically', () => {
  render(<><RunQualityBadge resultId="fixture" /><RunQualityPanel resultId="fixture" /></>);
  expect(screen.getByLabelText('계산 품질 평가 불가 · 2D 전용')).toBeTruthy();
  expect(screen.getByText('A1 평가 불가 · 2D 전용')).toBeTruthy();
  expect(screen.queryByText(unsupportedGridState.errorMessage!)).toBeNull();
  expect(screen.queryByRole('button', {name: '계면 두께 그래프 PNG'})).toBeNull();
  expect(start).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', {name: '다시 분석'}));
  expect(start).toHaveBeenCalledTimes(1);
});

it('shows the same support boundary in the thickness analysis tool', () => {
  render(<InterfaceThicknessPanel resultId="fixture" />);
  expect(screen.getByText('평가 불가 · 2D 전용')).toBeTruthy();
  expect(screen.getByText(/이 실행의 출력 격자는 지원 범위/)).toBeTruthy();
  expect(screen.queryByText(unsupportedGridState.errorMessage!)).toBeNull();
  expect(start).not.toHaveBeenCalled();
});

it('shows the unsupported cause on the experiment board before expanding, with the saved observations inside', () => {
  render(<ExperimentQualityReports formId="form" rowId="row" />);
  expect(screen.getByText('A1 평가 불가 · 2D 전용')).toBeTruthy();
  const details = screen.getByText('판정 근거와 응고 결과').parentElement!;
  expect(within(details).getByRole('alert', {hidden: true}).textContent).toContain('3D 출력은 지원하지 않습니다');
  expect(screen.queryByText('분석 실패')).toBeNull();
  expect(screen.queryByText(unsupportedGridState.errorMessage!)).toBeNull();
  fireEvent.click(screen.getByText('판정 근거와 응고 결과'));
  expect(screen.getByRole('button', {name: '공유 보고서 JSON'})).toBeTruthy();
  expect(screen.queryByRole('button', {name: '계면 두께 그래프 PNG'})).toBeNull();
  expect(screen.getByText(/최종 7.6%/)).toBeTruthy();
});

it('retains other input failure messages and successful 2D metrics', () => {
  vi.mocked(useInterfaceThickness).mockReturnValue({...vi.mocked(useInterfaceThickness)('fixture'),
    state: {...unsupportedGridState, errorMessage: 'Unsupported BCTYPE: ADIABATIC_XY', report: null}});
  const view = render(<RunQualityPanel resultId="fixture" />);
  expect(screen.getByRole('alert').textContent).toBe('Unsupported BCTYPE: ADIABATIC_XY');
  expect(screen.queryByText(/2D 전용/)).toBeNull();
  view.unmount();
  render(<RunQualityReportDetails state={normalizeInterfaceThicknessState(fixture)} />);
  expect(screen.getByRole('heading', {name: 'A1 계면 품질 일시적 이상'})).toBeTruthy();
  expect(screen.getByText('60% · 프레임 20')).toBeTruthy();
  expect(screen.getByText('종료 시 이상 유지')).toBeTruthy();
  expect(screen.queryByText(/3D 출력은 지원하지 않습니다/)).toBeNull();
});
