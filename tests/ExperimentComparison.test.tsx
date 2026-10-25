import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useComparisonCatalog } from '@/components/simulation/comparison/useComparisonCatalog';
import { useComparisonSelection } from '@/components/simulation/comparison/useComparisonSelection';
import { useExperimentComparison } from '@/components/simulation/comparison/useExperimentComparison';
import { ExperimentComparisonReport } from '@/components/simulation/comparison/ExperimentComparisonReport';
import { ExperimentComparisonDialog } from '@/components/simulation/comparison/ExperimentComparisonDialog';
import { compareExperimentResults, discoverComparisonFields, discoverComparisonTimesteps, type ResultComparison, type ResultComparisonRequest } from '@/lib/api/resultComparison';
import { listSimulationResults } from '@/lib/api/results';
import { listSimulations } from '@/lib/api/simulations';
import { getComparisonWorkspace } from '@/lib/api/workbenchState';
import { notifyAuthSessionChanged } from '@/lib/authSessionEvents';
import reports from './fixtures/experiment-comparison.json';

vi.mock('@/lib/api/workbenchState', () => ({ getComparisonWorkspace: vi.fn(), saveComparisonWorkspace: vi.fn() }));
vi.mock('@/lib/api/resultComparison', () => ({ compareExperimentResults: vi.fn(), discoverComparisonFields: vi.fn(), discoverComparisonTimesteps: vi.fn() }));
vi.mock('@/lib/api/results', () => ({ listSimulationResults: vi.fn() }));
vi.mock('@/lib/api/simulations', () => ({ listSimulations: vi.fn() }));
afterEach(() => { cleanup(); vi.resetAllMocks(); });
const page = <T,>(items: T[], nextOffset: number | null = null) => ({ items, offset: 0, limit: 50, nextOffset });
const frame = { resultId: 'a', fieldName: 'SI', outputTimestep: 0, arrayAssociation: 'point' as const, component: 'scalar' as const };
const request: ResultComparisonRequest = { before: frame, after: { ...frame, resultId: 'b' }, timePolicy: 'selected_frames', region: { scope: 'whole_domain' } };
const execution = { resultId: 'a', jobId: 'job-a', simulationId: 's', title: '실험', submittedAt: '2026-10-18T12:00:00Z', inputSnapshot: { source: 'final_parameter_snapshot' as const, metadata: {}, parameters: {}, ambiguousInputNames: [] } };
const result = (report = reports.unknown_units_and_time): ResultComparison => ({ schemaVersion: 'pfm.result_comparison.v1', readOnly: true, before: execution, after: { ...execution, jobId: 'job-b' }, inputDifferences: [], report: report as unknown as ResultComparison['report'] });
function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { promise, resolve }; }
beforeEach(() => {
  vi.mocked(getComparisonWorkspace).mockResolvedValue({ schemaVersion: 'pfm.comparison_workspace.v1', revision: 0, updatedAt: null, status: 'empty', selection: null, result: null, beforeSimulationId: null, afterSimulationId: null, message: null });
  vi.mocked(listSimulations).mockResolvedValue({ items: [], page: 1, size: 50, total: 0 });
  vi.mocked(listSimulationResults).mockResolvedValue({ items: [] });
  vi.mocked(discoverComparisonFields).mockResolvedValue(page(['SI']));
  vi.mocked(discoverComparisonTimesteps).mockResolvedValue(page([{ timestep: 0, sizeBytes: 10 }, { timestep: 100, sizeBytes: 10 }], 50));
});

it('keeps sparse observed output labels and cancels prior owner replies', async () => {
  const pending = deferred<ReturnType<typeof page<number>>>();
  const first = vi.fn(() => pending.promise);
  const second = vi.fn(async () => page([0, 100, 900]));
  const hook = renderHook(({ loader }) => useComparisonCatalog(loader), { initialProps: { loader: first as typeof second } });
  hook.rerender({ loader: second });
  await waitFor(() => expect(hook.result.current.items).toEqual([0, 100, 900]));
  await act(async () => pending.resolve(page([777])));
  expect(hook.result.current.items).toEqual([0, 100, 900]);
});

it('preserves loaded items on a later page failure and exposes retry', async () => {
  const loader = vi.fn().mockResolvedValueOnce(page([0, 100], 50)).mockRejectedValueOnce(new Error('다음 목록 연결 오류'));
  const hook = renderHook(() => useComparisonCatalog<number>(loader));
  await waitFor(() => expect(hook.result.current.next).toBe(50));
  await act(async () => { await hook.result.current.loadMore(); });
  expect(hook.result.current.items).toEqual([0, 100]);
  expect(hook.result.current.error).toContain('연결 오류');
});

it('loads stored execution results only and clears child choices when experiment changes', async () => {
  const hook = renderHook(() => useComparisonSelection({ simulationId: 'sim-a', resultId: 'a', fieldName: 'SI', outputTimestep: 0 }));
  await waitFor(() => expect(discoverComparisonTimesteps).toHaveBeenCalled());
  expect(listSimulationResults).toHaveBeenCalledWith('sim-a', expect.objectContaining({ sync: false }));
  expect(hook.result.current.frame?.outputTimestep).toBe(0);
  act(() => hook.result.current.setSimulation('sim-b'));
  expect(hook.result.current.frame).toBeNull();
  expect(hook.result.current.selection.resultId).toBe('');
  expect(hook.result.current.selection.timestep).toBeNull();
});

it('never publishes a late comparison after the selection changed', async () => {
  const pending = deferred<ResultComparison>();
  vi.mocked(compareExperimentResults).mockReturnValue(pending.promise);
  const hook = renderHook(({ body }) => useExperimentComparison(body), { initialProps: { body: request } });
  act(() => { void hook.result.current.run(); });
  hook.rerender({ body: { ...request, after: { ...frame, resultId: 'c' } } });
  await act(async () => pending.resolve(result()));
  expect(hook.result.current.result).toBeNull();
  expect(hook.result.current.loading).toBe(false);
  expect(vi.mocked(compareExperimentResults).mock.calls[0][1]?.signal?.aborted).toBe(true);
});

it('cancels an in-flight comparison without presenting its eventual result', async () => {
  const pending = deferred<ResultComparison>();
  vi.mocked(compareExperimentResults).mockReturnValue(pending.promise);
  const hook = renderHook(() => useExperimentComparison(request));
  act(() => { void hook.result.current.run(); });
  act(() => hook.result.current.cancel());
  await act(async () => pending.resolve(result()));
  expect(hook.result.current.result).toBeNull();
  expect(hook.result.current.loading).toBe(false);
});

it('preserves truthful comparison errors and does not send parameter or execution actions', async () => {
  vi.mocked(compareExperimentResults).mockRejectedValue(new Error('원본 출력이 변경되었습니다.'));
  const hook = renderHook(() => useExperimentComparison(request));
  await act(async () => { await hook.result.current.run(); });
  expect(hook.result.current.error).toContain('원본 출력이 변경');
  expect(hook.result.current.result).toBeNull();
  expect(compareExperimentResults).toHaveBeenCalledTimes(1);
});

it('shows unknown units and physical time without manufacturing percent values or a delta', () => {
  render(<ExperimentComparisonReport result={result()} />);
  expect(screen.queryByRole('region', { name: '동일 위치 수치 차이' })).toBeNull();
  expect(screen.getAllByText(/초 단위 시간 미확인/)).toHaveLength(2);
  expect(screen.getByText(/값의 단위:/).textContent).toContain('미확인');
  expect(screen.getByText(/입력의 차이만으로/)).toBeTruthy();
  expect(screen.getAllByText(/공간 가중평균은/)).toHaveLength(2);
});

it('shows a delta only for the strictly aligned original-byte calculation fixture', () => {
  render(<ExperimentComparisonReport result={result(reports.aligned)} />);
  expect(screen.getByRole('region', { name: '동일 위치 수치 차이' })).toBeTruthy();
  expect(screen.getByText(/B − A \(K\)/)).toBeTruthy();
});

it('opens from the viewer and closes private state on authentication replacement', async () => {
  render(<ExperimentComparisonDialog />);
  fireEvent.click(screen.getByRole('button', { name: '시뮬레이션 비교' }));
  await waitFor(() => expect(screen.getByRole('dialog')).toBeTruthy());
  expect((await screen.findByRole('button', { name: '원본 비교' }) as HTMLButtonElement).disabled).toBe(true);
  act(() => notifyAuthSessionChanged());
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});

it('requires distinct executions before enabling comparison', async () => {
  vi.mocked(listSimulations).mockResolvedValue({ items: [{ simulationId: 's', title: '실험', status: 'ready', createdAt: '', updatedAt: '', lastExecutedAt: null }], page: 1, size: 50, total: 1 });
  vi.mocked(listSimulationResults).mockResolvedValue({ items: [{ resultId: 'a', jobId: 'job-a', status: 'completed', createdAt: '2026-10-18T12:00:00' }] });
  render(<ExperimentComparisonDialog seed={{ simulationId: 's', resultId: 'a', fieldName: 'SI', outputTimestep: 0 }} />);
  fireEvent.click(screen.getByRole('button', { name: '시뮬레이션 비교' }));
  await waitFor(() => expect((screen.getByLabelText('시뮬레이션 B 선택') as HTMLSelectElement).options.length).toBe(2));
  expect(Array.from((screen.getByLabelText('시뮬레이션 B 선택') as HTMLSelectElement).options).map(option => option.text)).toContain('실험');
  fireEvent.change(screen.getByLabelText('시뮬레이션 B 선택'), { target: { value: 's' } });
  await waitFor(() => expect((screen.getByLabelText('시뮬레이션 B 실행 결과') as HTMLSelectElement).disabled).toBe(false));
  fireEvent.change(screen.getByLabelText('시뮬레이션 B 실행 결과'), { target: { value: 'a' } });
  await waitFor(() => expect((screen.getByLabelText('시뮬레이션 B 출력 필드') as HTMLSelectElement).disabled).toBe(false));
  fireEvent.change(screen.getByLabelText('시뮬레이션 B 출력 필드'), { target: { value: 'SI' } });
  await waitFor(() => expect((screen.getByLabelText('시뮬레이션 B 출력 번호') as HTMLSelectElement).disabled).toBe(false));
  fireEvent.change(screen.getByLabelText('시뮬레이션 B 출력 번호'), { target: { value: '0' } });
  expect((screen.getByRole('button', { name: '원본 비교' }) as HTMLButtonElement).disabled).toBe(true);
  expect(compareExperimentResults).not.toHaveBeenCalled();
});

it('does not revive old evidence when selections change away and back', async () => {
  vi.mocked(compareExperimentResults).mockResolvedValue(result());
  const hook = renderHook(({ body }) => useExperimentComparison(body), { initialProps: { body: request } });
  await act(async () => { await hook.result.current.run(); });
  expect(hook.result.current.result).not.toBeNull();
  hook.rerender({ body: { ...request, after: { ...frame, resultId: 'another' } } });
  hook.rerender({ body: request });
  expect(hook.result.current.result).toBeNull();
});

it('links comparison values to saved calculation details without issuing another calculation', () => {
  const saved = result();
  saved.report.before = { ...saved.report.before, statistics: { ...saved.report.before.statistics, mean: 0.067436519416 }, scientific_context: {
    guide_version: '2026-10-18.1', admitted_claims: ['stored_value_range'], claim_evidence: { stored_value_range: ['/statistics/minimum'] }, restricted_claims: [{ id: 'signed_front_advance', reason: 'FRONT_DISPLACEMENT_NOT_COMPUTED' }],
  } };
  render(<ExperimentComparisonReport result={saved} />);
  expect(screen.getAllByText('E1 · 원본 수치와 식별 정보')).toHaveLength(2);
  fireEvent.click(screen.getAllByText('E2 · 계산·해석 근거')[0]);
  expect(screen.getAllByText(/여러 시점의 계면 정의와 전선 위치/).length).toBeGreaterThan(0);
  expect(screen.getByText(/0.067436519416/)).toBeTruthy();
  expect(compareExperimentResults).not.toHaveBeenCalled();
});
