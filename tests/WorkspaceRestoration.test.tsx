import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { getViewerWorkspace, saveViewerWorkspace, getComparisonWorkspace, saveComparisonWorkspace, type ViewerWorkspace, type ComparisonWorkspace } from '@/lib/api/workbenchState';
import { listViewerSnapshots, getViewerSnapshot, type ViewerSnapshot } from '@/lib/api/workbenchState';
import { useViewerWorkspace } from '@/components/simulation/workbench/state/useViewerWorkspace';
import { matchesSavedViewerFrame, restoreAnalysisTools } from '@/components/simulation/workbench/state/viewerWorkspaceRestoration';
import { SavedComparisonPanel } from '@/components/simulation/comparison/SavedComparisonPanel';
import { useAnalysisWorkspace } from '@/components/simulation/viewer/analysis/useAnalysisWorkspace';
import { createDefaultAnalysisConfig } from '@/components/simulation/viewer/analysis/analysisRegistry';
import { notifyAuthSessionChanged } from '@/lib/authSessionEvents';
import { discoverComparisonFields, discoverComparisonTimesteps } from '@/lib/api/resultComparison';
import { listSimulations } from '@/lib/api/simulations';
import { listSimulationResults } from '@/lib/api/results';
import reports from './fixtures/experiment-comparison.json';

vi.mock('@/lib/api/workbenchState', () => ({ getViewerWorkspace: vi.fn(), listViewerSnapshots: vi.fn(), getViewerSnapshot: vi.fn(), saveViewerWorkspace: vi.fn(), getComparisonWorkspace: vi.fn(), saveComparisonWorkspace: vi.fn() }));
vi.mock('@/lib/api/resultComparison', () => ({ compareExperimentResults: vi.fn(), discoverComparisonFields: vi.fn(), discoverComparisonTimesteps: vi.fn() }));
vi.mock('@/lib/api/simulations', () => ({ listSimulations: vi.fn() }));
vi.mock('@/lib/api/results', () => ({ listSimulationResults: vi.fn() }));
afterEach(() => { cleanup(); vi.resetAllMocks(); });
const frame = { resultId: 'result-a', fieldName: 'SI', outputTimestep: 100, arrayAssociation: 'point' as const, component: 0 as const, contentVersion: 'a'.repeat(64), physicalTime: null, sourceKind: 'original' as const };
const selection = { sessionId: 'session-a', simulationId: 'sim-a', jobId: 'job-a', frame: { resultId: frame.resultId, fieldName: frame.fieldName, outputTimestep: 100, arrayAssociation: frame.arrayAssociation, component: 0, expectedContentVersion: frame.contentVersion, expectedPhysicalTime: null }, tools: [], indexRegion: [0, 10, 0, 0, 0, 5] as [number, number, number, number, number, number] };
const viewer = (): ViewerWorkspace => ({ schemaVersion: 'pfm.viewer_workspace.v1', status: 'current', revision: 4, updatedAt: '2026-10-19T01:00:00Z', selection, message: null });
function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { promise, resolve }; }
const options = () => ({ initialSnapshotId: 'saved', sessionId: 'session-a', simulationId: 'sim-a', ready: true, navigate: vi.fn(), open: vi.fn().mockResolvedValue(undefined) });
beforeEach(() => {
  vi.mocked(getViewerWorkspace).mockResolvedValue(viewer());
  vi.mocked(listViewerSnapshots).mockResolvedValue({items: []});
  vi.mocked(getViewerSnapshot).mockResolvedValue({ ...viewer(), snapshotId: 'saved', name: 'SI', updatedAt: '2026-12-19T00:00:00Z' });
  vi.mocked(listSimulations).mockResolvedValue({ items: [], total: 0, page: 1, size: 50 });
  vi.mocked(listSimulationResults).mockResolvedValue({ items: [] });
  vi.mocked(discoverComparisonFields).mockResolvedValue({ items: ['SI'], offset: 0, limit: 50, nextOffset: null });
  vi.mocked(discoverComparisonTimesteps).mockResolvedValue({ items: [{ timestep: 100, sizeBytes: 20 }], offset: 0, limit: 50, nextOffset: null });
});

it('opens an explicit saved link only after matching the session and simulation', async () => {
  const opts = options();
  const hook = renderHook(({ sessionId }) => useViewerWorkspace({ ...opts, sessionId }), { initialProps: { sessionId: 'other' } });
  await waitFor(() => expect(opts.navigate).toHaveBeenCalledWith('session-a'));
  expect(opts.open).not.toHaveBeenCalled();
  hook.rerender({sessionId: 'session-a'});
  await waitFor(() => expect(opts.open).toHaveBeenCalledOnce());
  expect(getViewerWorkspace).not.toHaveBeenCalled();
});

it.each(['stale', 'unavailable'] as const)('rejects a %s saved link', async status => {
  const opts = options();
  vi.mocked(getViewerSnapshot).mockResolvedValue({ ...viewer(), snapshotId: 'saved', name: 'SI', updatedAt: '2026-12-19T00:00:00Z', status, selection: null, message: '원본 확인 필요' });
  const hook = renderHook(() => useViewerWorkspace(opts));
  await waitFor(() => expect(hook.result.current.controller.message).toBe('원본 확인 필요'));
  expect(opts.navigate).not.toHaveBeenCalled();
  expect(hook.result.current.controller.restored).toBeNull();
});

it('discards a late previous-account restore', async () => {
  const pending = deferred<ViewerSnapshot>();
  vi.mocked(getViewerSnapshot).mockReturnValueOnce(pending.promise);
  const opts = options();
  const hook = renderHook(({ id }) => useViewerWorkspace({...opts, initialSnapshotId: id}), {initialProps: {id: 'saved' as string | null}});
  hook.rerender({id: null});
  act(() => notifyAuthSessionChanged());
  await act(async () => pending.resolve({ ...viewer(), snapshotId: 'saved', name: 'SI', updatedAt: '2026-12-19T00:00:00Z' }));
  expect(hook.result.current.controller.restored).toBeNull();
  expect(opts.open).not.toHaveBeenCalled();
  expect(opts.navigate).not.toHaveBeenCalled();
});

it.each([{ contentVersion: 'b'.repeat(64) }, { physicalTime: 1 }, { outputTimestep: 101 }, { fieldName: 'TEMP' }, { resultId: 'another' }, { arrayAssociation: 'cell' as const }, { component: 1 }])('binds restored analysis to the exact completed original %j', change => {
  expect(matchesSavedViewerFrame(frame, selection)).toBe(true);
  expect(matchesSavedViewerFrame({ ...frame, ...change }, selection)).toBe(false);
});

it('restores analysis inputs without cached outcomes and allocates unique tool ids afterwards', () => {
  const config = createDefaultAnalysisConfig(null, 'SI');
  const saved = { ...selection, tools: [{ id: 'analysis-1', type: 'slice' as const, field: 'SI', enabled: true, visible: true, collapsed: false, config, sourceInstanceId: null }] };
  const hook = renderHook(() => useAnalysisWorkspace(null, 'result-a', 100));
  act(() => hook.result.current.restore(restoreAnalysisTools(saved)));
  act(() => hook.result.current.add('threshold'));
  expect(new Set(hook.result.current.instances.map(item => item.id)).size).toBe(2);
  expect(hook.result.current.outcomes).toEqual({});
});

function comparison(status: ComparisonWorkspace['status'] = 'current'): ComparisonWorkspace {
  const before = { resultId: 'result-a', fieldName: 'SI', outputTimestep: 100, arrayAssociation: 'point' as const, component: 'scalar' as const };
  const execution = { resultId: 'result-a', jobId: 'job-a', simulationId: 'sim-a', title: '실험 A', submittedAt: '2026-10-19', inputSnapshot: { source: 'unavailable' as const, metadata: {}, parameters: {}, ambiguousInputNames: [] } };
  return { schemaVersion: 'pfm.comparison_workspace.v1', revision: 7, updatedAt: null, status,
    selection: { before, after: { ...before, resultId: 'result-b' }, timePolicy: 'selected_frames', region: { scope: 'whole_domain' } },
    beforeSimulationId: 'sim-a', afterSimulationId: 'sim-b', message: status === 'current' ? null : '원본 정보가 바뀌었습니다.',
    result: status !== 'current' ? null : { schemaVersion: 'pfm.result_comparison.v1', readOnly: true, before: execution, after: { ...execution, jobId: 'job-b' }, inputDifferences: [], report: reports.unknown_units_and_time as unknown as NonNullable<ComparisonWorkspace['result']>['report'] } };
}

it('restores a validated comparison without rerunning calculation and hides it after selection change', async () => {
  vi.mocked(getComparisonWorkspace).mockResolvedValue(comparison());
  render(<SavedComparisonPanel />);
  await screen.findAllByText(/원본 SHA-256/);
  expect(saveComparisonWorkspace).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('시뮬레이션 A 출력 번호'), { target: { value: '' } });
  expect(screen.queryAllByText(/원본 SHA-256/)).toHaveLength(0);
});

it('restores stale comparison choices but requires an explicit new server calculation', async () => {
  vi.mocked(getComparisonWorkspace).mockResolvedValue(comparison('stale'));
  vi.mocked(saveComparisonWorkspace).mockResolvedValue({ ...comparison(), revision: 8 });
  render(<SavedComparisonPanel />);
  await screen.findByText('원본 정보가 바뀌었습니다.');
  expect(screen.queryAllByText(/원본 SHA-256/)).toHaveLength(0);
  fireEvent.click(screen.getByRole('button', { name: '원본 비교' }));
  await waitFor(() => expect(saveComparisonWorkspace).toHaveBeenCalledWith(7, comparison().selection, expect.any(AbortSignal)));
  await screen.findAllByText(/원본 SHA-256/);
});


it('keeps the saved ROI explicit when restoring and recalculating a comparison', async () => {
  const saved = comparison('stale');
  saved.selection!.region = { scope: 'roi', bounds: [0, 10, 0, 0, 0, 5] };
  vi.mocked(getComparisonWorkspace).mockResolvedValue(saved);
  vi.mocked(saveComparisonWorkspace).mockResolvedValue(comparison());
  render(<SavedComparisonPanel />);
  await screen.findByText(/저장한 좌표 영역/);
  fireEvent.click(screen.getByRole('button', { name: '원본 비교' }));
  await waitFor(() => expect(saveComparisonWorkspace).toHaveBeenCalledWith(7, saved.selection, expect.any(AbortSignal)));
});

it('explicit evidence navigation dismisses pending restoration without overwriting the saved work', async () => {
  const opts = options();
  const hook = renderHook(({ ready }) => useViewerWorkspace({ ...opts, ready }), { initialProps: { ready: false } });
  await waitFor(() => expect(opts.navigate).toHaveBeenCalledOnce());
  act(() => hook.result.current.dismissRestoration());
  hook.rerender({ ready: true });
  expect(opts.open).not.toHaveBeenCalled(); expect(hook.result.current.controller.restored).toBeNull();
  expect(saveViewerWorkspace).not.toHaveBeenCalled();
});
