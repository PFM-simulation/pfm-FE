import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ExperimentQualityReports } from '@/components/pages/simulation/feedback/ExperimentQualityReports';
import { getExperimentQuality, getExperimentQualityGraph, supportsExperimentQuality, type ExperimentQualityReport } from '@/lib/api/experimentQuality';
import { normalizeInterfaceThicknessState } from '@/lib/api/interfaceThickness';
import { notifyAuthSessionChanged } from '@/lib/authSessionEvents';
import fixture from './fixtures/experiment-quality-report.json';

vi.mock('@/lib/api/experimentQuality', () => ({getExperimentQuality: vi.fn(), getExperimentQualityGraph: vi.fn(), supportsExperimentQuality: vi.fn()}));
const item: ExperimentQualityReport = {jobId: 'job', resultId: 'result', title: '공유된 실험', status: 'completed',
  message: null, filesPublished: true, updatedAt: fixture.updatedAt, hasGraph: true, analysis: normalizeInterfaceThicknessState(fixture)};
beforeEach(() => {
  vi.mocked(supportsExperimentQuality).mockResolvedValue(true);
  vi.mocked(getExperimentQuality).mockResolvedValue({items: [item], page: 1, size: 10, total: 1});
  vi.mocked(getExperimentQualityGraph).mockResolvedValue(new Blob(['png'], {type: 'image/png'}));
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  vi.stubGlobal('URL', Object.assign(URL, {createObjectURL: vi.fn(() => 'blob:quality'), revokeObjectURL: vi.fn()}));
});
afterEach(() => {cleanup(); vi.restoreAllMocks(); vi.resetAllMocks(); vi.useRealTimers();});
it('shows the public A1 report, independent ending status and A5 plus downloadable graph', async () => {
  render(<ExperimentQualityReports formId="form" rowId="row" />);
  await screen.findByText('공유된 실험');
  expect(screen.getByText('평가 완료 · 일시적 이상')).toBeTruthy();
  expect(screen.getByText(/코드 버전 게시 완료/)).toBeTruthy();
  expect(screen.getByText('종료 시 이상 유지')).toBeTruthy();
  expect(screen.getAllByText(/목표 온도 미도달/).length).toBeGreaterThan(0);
  fireEvent.click(screen.getByText('판정 근거와 응고 결과'));
  fireEvent.click(screen.getByRole('button', {name: '계면 두께 그래프 PNG'}));
  await waitFor(() => expect(getExperimentQualityGraph).toHaveBeenCalledWith('form', 'row', 'job', fixture.createdAt, expect.any(AbortSignal)));
  expect(vi.mocked(HTMLAnchorElement.prototype.click).mock.contexts[0]).toHaveProperty('download', '공유된 실험_thickness_vs_frame.png');
  expect(screen.queryByRole('button', {name: /다시 분석|기준 저장/})).toBeNull();
});
it('keeps the previous report explicitly marked while a new analysis is pending', async () => {
  vi.mocked(getExperimentQuality).mockResolvedValue({items: [{...item, status: 'evaluating'}], page: 1, size: 10, total: 1});
  render(<ExperimentQualityReports formId="form" rowId="row" />);
  await screen.findByText('평가 중');
  expect(screen.getByText(/이전에 게시된 보고서/)).toBeTruthy();
  expect(screen.queryByText('평가 완료 · 일시적 이상')).toBeNull();
});
it('does not read reports on an unsupported API', async () => {
  vi.mocked(supportsExperimentQuality).mockResolvedValue(false);
  render(<ExperimentQualityReports formId="form" rowId="row" />);
  await screen.findByText(/API 서버 업데이트 후/);
  expect(getExperimentQuality).not.toHaveBeenCalled();
});
it('aborts and removes old report data when the account changes', async () => {
  render(<ExperimentQualityReports formId="form" rowId="row" />);
  await screen.findByText('공유된 실험');
  const signal = vi.mocked(getExperimentQuality).mock.calls[0][3];
  vi.mocked(getExperimentQuality).mockImplementation(() => new Promise(() => {}));
  act(() => notifyAuthSessionChanged());
  expect(signal.aborted).toBe(true);
  expect(screen.queryByText('공유된 실험')).toBeNull();
});
it('polls running reports and cancels timers and requests on unmount', async () => {
  vi.useFakeTimers();
  vi.mocked(getExperimentQuality).mockResolvedValue({items: [{...item, status: 'evaluating', analysis: null}], page: 1, size: 10, total: 1});
  const view = render(<ExperimentQualityReports formId="form" rowId="row" />);
  await act(async () => { await Promise.resolve(); });
  expect(getExperimentQuality).toHaveBeenCalledTimes(1);
  await act(async () => { await vi.advanceTimersByTimeAsync(10000); });
  expect(getExperimentQuality).toHaveBeenCalledTimes(2);
  view.unmount();
  await vi.advanceTimersByTimeAsync(30000);
  expect(getExperimentQuality).toHaveBeenCalledTimes(2);
});
