import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import vtkCamera from '@kitware/vtk.js/Rendering/Core/Camera';
import * as api from '@/lib/api/workbenchState';
import { useViewerWorkspace } from '@/components/simulation/workbench/state/useViewerWorkspace';
import { useViewerSnapshots } from '@/components/simulation/workbench/state/useViewerSnapshots';
import { ViewerSnapshotsDialog } from '@/components/simulation/workbench/state/ViewerSnapshotsDialog';
import { applyViewerCamera, captureViewerCamera, isValidViewerCamera, restoredViewerPlane, resolveViewerPlane } from '@/components/simulation/workbench/state/viewerCameraState';
import { getVtkGridCameraPosition } from '@/components/simulation/viewer/vtkGridPlaceholder';
import { notifyAuthSessionChanged } from '@/lib/authSessionEvents';

vi.mock('@/lib/api/workspaceExperiment', () => ({ publishWorkspaceExperiment: vi.fn().mockResolvedValue({ rowId: 'post' }) }));
vi.mock('@/lib/api/workbenchState', () => ({ getViewerWorkspace: vi.fn(), saveViewerWorkspace: vi.fn(), listViewerSnapshots: vi.fn(), getViewerSnapshot: vi.fn(), createViewerSnapshot: vi.fn(), updateViewerSnapshot: vi.fn(), deleteViewerSnapshot: vi.fn() }));
const frame = { resultId: 'result-a', fieldName: 'SI', outputTimestep: 100, arrayAssociation: 'point' as const, component: 0, contentVersion: 'a'.repeat(64), physicalTime: null, sourceKind: 'original' as const };
const camera: api.ViewerCameraState = { position: [4, 8, 12], focalPoint: [1, 2, 3], viewUp: [0, 1, 0], parallelProjection: false, parallelScale: 2.5, viewAngle: 42, clippingRange: [0.1, 1000], lock2dView: false };
const selection: api.ViewerWorkspaceSelection = { sessionId: 'session-a', simulationId: 'sim-a', jobId: 'job-a', frame: { resultId: 'result-a', fieldName: 'SI', outputTimestep: 100, arrayAssociation: 'point', component: 0, expectedContentVersion: frame.contentVersion, expectedPhysicalTime: null }, tools: [], indexRegion: null, camera };
const capture = { jobId: 'job-a', frame, tools: [], indexRegion: null, camera };
const snapshot: api.ViewerSnapshot = { schemaVersion: 'pfm.viewer_workspace.v1', snapshotId: 'snapshot-a', name: 'SI 100', revision: 3, updatedAt: '2026-10-20T01:00:00Z', status: 'current', selection, message: null };
const metadata = { snapshotId: snapshot.snapshotId, name: snapshot.name, revision: snapshot.revision, updatedAt: snapshot.updatedAt };
const workspace: api.ViewerWorkspace = { schemaVersion: 'pfm.viewer_workspace.v1', revision: 0, status: 'empty', selection: null, message: null, updatedAt: null };
function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { promise, resolve }; }
beforeEach(() => {
  vi.mocked(api.getViewerWorkspace).mockResolvedValue(workspace);
  vi.mocked(api.listViewerSnapshots).mockResolvedValue({ items: [metadata] });
  vi.mocked(api.getViewerSnapshot).mockResolvedValue(snapshot);
  vi.mocked(api.createViewerSnapshot).mockResolvedValue(snapshot);
  vi.mocked(api.updateViewerSnapshot).mockResolvedValue({ ...snapshot, revision: 4 });
  vi.mocked(api.deleteViewerSnapshot).mockResolvedValue(undefined);
});
afterEach(() => { cleanup(); vi.resetAllMocks(); });
const options = () => ({ selection: () => selection, restore: vi.fn() });

it.each([true, false])('round-trips real vtk camera position, zoom, projection=%s, angle and clip range', projection => {
  const source = vtkCamera.newInstance(); const target = vtkCamera.newInstance();
  expect(applyViewerCamera(source, { ...camera, parallelProjection: projection })).toBe(true);
  const saved = captureViewerCamera(source, false)!;
  expect(saved).toEqual({ ...camera, parallelProjection: projection });
  expect(applyViewerCamera(target, saved)).toBe(true);
  expect(captureViewerCamera(target, false)).toEqual(saved);
  source.delete(); target.delete();
});

it.each(['xy', 'yz'] as const)('keeps the saved locked %s plane when the current grid defaults to XZ on subsequent renders', plane => {
  const source = vtkCamera.newInstance(); const target = vtkCamera.newInstance();
  const saved = { ...camera, focalPoint: [0, 0, 0] as [number, number, number], position: getVtkGridCameraPosition([0, 0, 0], 12, plane),
    viewUp: (plane === 'xy' ? [0, 1, 0] : [0, 0, 1]) as [number, number, number], lock2dView: true, viewPlane: plane };
  expect(applyViewerCamera(source, saved)).toBe(true);
  const captured = captureViewerCamera(source, true, plane)!;
  expect(captured.viewPlane).toBe(plane);
  target.setPosition(...getVtkGridCameraPosition([0, 0, 0], 12, 'xz'));
  expect(applyViewerCamera(target, captured)).toBe(true);
  const retainedPlane = restoredViewerPlane(captured);
  expect(resolveViewerPlane(retainedPlane, 'xz')).toBe(plane);
  target.setPosition(...getVtkGridCameraPosition([0, 0, 0], 12, resolveViewerPlane(retainedPlane, 'xz')));
  expect(captureViewerCamera(target, true, plane)).toEqual(captured);
  expect(restoredViewerPlane({ ...captured, viewPlane: null })).toBe(plane);
  expect(resolveViewerPlane(null, 'xz')).toBe('xz');
  source.delete(); target.delete();
});

it('accepts omitted optional fields serialized as null by the API', () => {
  const target = vtkCamera.newInstance();
  const saved = { ...camera, clippingRange: null, lock2dView: null, viewPlane: null };
  expect(isValidViewerCamera(saved)).toBe(true); expect(applyViewerCamera(target, saved)).toBe(true);
  expect(target.getPosition()).toEqual(camera.position);
  expect(restoredViewerPlane(saved)).toBeNull(); target.delete();
});

it.each([{ parallelScale: 0 }, { viewAngle: 180 }, { position: [NaN, 0, 0] }, { position: [1, 2, 3] }, { viewUp: [0, 0, 0] }, { viewUp: [3, 6, 9] }, { clippingRange: [1, 1] }, { clippingRange: [0, 10] }])('rejects invalid camera %j before mutating a renderer', change => {
  const target = vtkCamera.newInstance(); const before = captureViewerCamera(target, true);
  const invalid = { ...camera, ...change } as api.ViewerCameraState;
  expect(isValidViewerCamera(invalid)).toBe(false); expect(applyViewerCamera(target, invalid)).toBe(false);
  expect(captureViewerCamera(target, true)).toEqual(before); target.delete();
});

it('loads metadata only when requested, then creates/updates/deletes with independent revisions', async () => {
  const hook = renderHook(() => useViewerSnapshots(options()));
  expect(api.listViewerSnapshots).not.toHaveBeenCalled();
  await act(async () => { await hook.result.current.load(); });
  expect(hook.result.current.items).toEqual([metadata]); expect(api.getViewerSnapshot).not.toHaveBeenCalled();
  await act(async () => { await hook.result.current.create('  SI 100  ', capture); });
  expect(api.createViewerSnapshot).toHaveBeenCalledWith('SI 100', selection, expect.any(AbortSignal));
  await act(async () => { await hook.result.current.update(hook.result.current.items[0], capture); });
  expect(api.updateViewerSnapshot).toHaveBeenCalledWith('snapshot-a', 3, 'SI 100', selection, expect.any(AbortSignal));
  expect(hook.result.current.items[0].revision).toBe(4);
  await act(async () => { await hook.result.current.remove(hook.result.current.items[0]); });
  expect(api.deleteViewerSnapshot).toHaveBeenCalledWith('snapshot-a', 4, expect.any(AbortSignal));
  expect(hook.result.current.items).toEqual([]); expect(api.saveViewerWorkspace).not.toHaveBeenCalled();
});

it.each(['stale', 'unavailable'] as const)('revalidates named %s source before opening and preserves the current view', async status => {
  vi.mocked(api.getViewerSnapshot).mockResolvedValue({ ...snapshot, status, selection: null, message: '원본 확인 필요' });
  const opts = options(); const hook = renderHook(() => useViewerSnapshots(opts));
  await act(async () => { expect(await hook.result.current.open(metadata)).toBe(false); });
  expect(api.getViewerSnapshot).toHaveBeenCalledWith('snapshot-a', expect.any(AbortSignal));
  expect(opts.restore).not.toHaveBeenCalled(); expect(hook.result.current.message).toBe('원본 확인 필요');
});

it('keeps local metadata on a revision conflict and refreshes only explicitly', async () => {
  const hook = renderHook(() => useViewerSnapshots(options()));
  await act(async () => { await hook.result.current.load(); });
  vi.mocked(api.updateViewerSnapshot).mockRejectedValue(new Error('revision conflict'));
  await act(async () => { expect(await hook.result.current.update(metadata, capture)).toBe(false); });
  expect(hook.result.current.items).toEqual([metadata]); expect(hook.result.current.message).toBe('revision conflict');
  expect(api.listViewerSnapshots).toHaveBeenCalledOnce();
});

it.each(['list', 'open', 'save'] as const)('discards late %s from the previous account', async action => {
  const pending = deferred<api.ViewerSnapshot & { items: typeof metadata[] }>();
  if (action === 'list') vi.mocked(api.listViewerSnapshots).mockReturnValue(pending.promise);
  if (action === 'open') vi.mocked(api.getViewerSnapshot).mockReturnValue(pending.promise);
  if (action === 'save') vi.mocked(api.createViewerSnapshot).mockReturnValue(pending.promise);
  const opts = options(); const hook = renderHook(() => useViewerSnapshots(opts));
  let request!: Promise<boolean>;
  act(() => { request = action === 'list' ? hook.result.current.load() : action === 'open' ? hook.result.current.open(metadata) : hook.result.current.create('SI 100', capture); });
  act(() => notifyAuthSessionChanged());
  await act(async () => { pending.resolve({ ...snapshot, items: [metadata] }); expect(await request).toBe(false); });
  expect(hook.result.current.items).toEqual([]); expect(hook.result.current.message).toBeNull(); expect(opts.restore).not.toHaveBeenCalled();
});

it('saves camera in the last view and opens a named view through the existing validated session flow', async () => {
  const opts = { initialSessionId: null, sessionId: 'session-a', simulationId: 'sim-a', ready: true, navigate: vi.fn(), open: vi.fn().mockResolvedValue(undefined) };
  const hook = renderHook(() => useViewerWorkspace(opts));
  await waitFor(() => expect(hook.result.current.controller.ready).toBe(true));
  vi.mocked(api.saveViewerWorkspace).mockResolvedValue({ ...workspace, revision: 1, status: 'current', selection });
  await act(async () => { await hook.result.current.controller.save('job-a', frame, [], null, camera); });
  expect(api.saveViewerWorkspace).toHaveBeenCalledWith(0, selection, expect.any(AbortSignal));
  await act(async () => { await hook.result.current.controller.snapshots.open(metadata); });
  expect(opts.navigate).toHaveBeenCalledWith('session-a');
  await waitFor(() => expect(opts.open).toHaveBeenCalledWith(selection, expect.any(Function)));
  expect(hook.result.current.controller.restored?.selection.camera).toEqual(camera);
  expect(api.saveViewerWorkspace).toHaveBeenCalledOnce();
});

it.each(['replacement', 'dismiss'] as const)('ignores the late previous view failure after %s', async next => {
  let rejectFirst!: (error: Error) => void;
  const first = new Promise<void>((_, reject) => { rejectFirst = reject; });
  const opts = { initialSessionId: null, sessionId: 'session-a', simulationId: 'sim-a', ready: true, navigate: vi.fn(), open: vi.fn().mockReturnValueOnce(first).mockResolvedValue(undefined) };
  const hook = renderHook(() => useViewerWorkspace(opts));
  await waitFor(() => expect(hook.result.current.controller.ready).toBe(true));
  await act(async () => { await hook.result.current.controller.snapshots.open(metadata); });
  await waitFor(() => expect(opts.open).toHaveBeenCalledOnce());
  const isFirstCurrent = opts.open.mock.calls[0][1];
  expect(isFirstCurrent()).toBe(true);
  const second = { ...snapshot, snapshotId: 'snapshot-b', selection: { ...selection, frame: { ...selection.frame, outputTimestep: 101 } } };
  if (next === 'replacement') {
    vi.mocked(api.getViewerSnapshot).mockResolvedValue(second);
    await act(async () => { await hook.result.current.controller.snapshots.open({ ...metadata, snapshotId: 'snapshot-b' }); });
    await waitFor(() => expect(opts.open).toHaveBeenCalledTimes(2));
  } else act(() => hook.result.current.dismissRestoration());
  expect(isFirstCurrent()).toBe(false);
  await act(async () => { rejectFirst(new Error('old failure')); });
  expect(hook.result.current.controller.restored?.selection ?? null).toEqual(next === 'replacement' ? second.selection : null);
  expect(hook.result.current.controller.message).not.toBe('old failure');
});

it('presents compact named-view actions, clears the dialog on account change and captures only on save', async () => {
  const takeCapture = vi.fn(() => capture);
  function Harness() { const controller = useViewerSnapshots(options()); return <ViewerSnapshotsDialog controller={controller} compact canSave capture={takeCapture} />; }
  render(<Harness />);
  fireEvent.click(screen.getByRole('button', { name: /저장한 보기|Saved views|simulation2.snapshots.title/ }));
  await waitFor(() => expect(screen.getByText('SI 100')).toBeTruthy());
  expect(takeCapture).not.toHaveBeenCalled();
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'private name' } });
  act(() => notifyAuthSessionChanged());
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(api.createViewerSnapshot).not.toHaveBeenCalled();
});
