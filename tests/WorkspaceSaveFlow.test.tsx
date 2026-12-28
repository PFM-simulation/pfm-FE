import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import * as api from '@/lib/api/workbenchState';
import { notifyAuthSessionChanged } from '@/lib/authSessionEvents';
import { useViewerWorkspace } from '@/components/simulation/workbench/state/useViewerWorkspace';
import { ViewerWorkspaceRestoreAction } from '@/components/simulation/workbench/state/ViewerWorkspaceRestoreAction';

vi.mock('@/lib/api/workbenchState', () => ({ getViewerWorkspace: vi.fn(), saveViewerWorkspace: vi.fn(), createViewerSnapshot: vi.fn(), getViewerSnapshot: vi.fn(), listViewerSnapshots: vi.fn(), updateViewerSnapshot: vi.fn() }));
const frame = { resultId: 'result', fieldName: 'SI', outputTimestep: 10, contentVersion: 'a'.repeat(64), physicalTime: null, sourceKind: 'original' as const, arrayAssociation: 'point' as const, component: 'scalar' as const };
const selection: api.ViewerWorkspaceSelection = { sessionId: 'session', simulationId: 'simulation', jobId: 'job', frame: { resultId: 'result', fieldName: 'SI', outputTimestep: 10, expectedContentVersion: frame.contentVersion, expectedPhysicalTime: null, arrayAssociation: 'point', component: 'scalar' }, tools: [], indexRegion: null };
const workspace: api.ViewerWorkspace = { schemaVersion: 'pfm.viewer_workspace.v1', revision: 0, updatedAt: null, status: 'empty', selection: null, message: null };
const snapshot: api.ViewerSnapshot = { ...workspace, status: 'current', snapshotId: 'snapshot', name: 'SI view', revision: 1, updatedAt: '2026-12-19T00:00:00Z', selection };
const options = () => ({ sessionTitle: 'SI view', sessionId: 'session', simulationId: 'simulation', ready: true, navigate: vi.fn(), open: vi.fn().mockResolvedValue(undefined) });
beforeEach(() => {
  vi.resetAllMocks(); notifyAuthSessionChanged();
  vi.mocked(api.getViewerWorkspace).mockResolvedValue(workspace);
  vi.mocked(api.saveViewerWorkspace).mockResolvedValue({ ...workspace, revision: 1, status: 'current', selection });
  vi.mocked(api.createViewerSnapshot).mockResolvedValue(snapshot);
  vi.mocked(api.listViewerSnapshots).mockResolvedValue({ items: [] });
  vi.mocked(api.getViewerSnapshot).mockResolvedValue(snapshot);
  vi.mocked(api.updateViewerSnapshot).mockResolvedValue({ ...snapshot, revision: 2 });
});
afterEach(cleanup);

it('restores 131 on reload or direct session entry, once the matching simulation is ready', async () => {
  const opts = options();
  const saved = { ...selection, frame: { ...selection.frame, outputTimestep: 131 } };
  vi.mocked(api.listViewerSnapshots).mockResolvedValue({ items: [
    { ...snapshot, snapshotId: 'more-recent', sessionId: 'other' },
    { ...snapshot, sessionId: 'session', jobId: 'job' },
  ] });
  vi.mocked(api.getViewerSnapshot).mockResolvedValue({ ...snapshot, selection: saved });
  const hook = renderHook(props => useViewerWorkspace({ ...opts, ...props, entrySessionId: 'session' }), {
    initialProps: { ready: false, sessionId: null as string | null, simulationId: null as string | null },
  });
  await waitFor(() => expect(api.getViewerSnapshot).toHaveBeenCalledWith('snapshot', expect.any(AbortSignal)));
  expect(opts.navigate).not.toHaveBeenCalled();
  expect(opts.open).not.toHaveBeenCalled();
  hook.rerender({ready: true, sessionId: 'session', simulationId: 'simulation'});
  await waitFor(() => expect(opts.open).toHaveBeenCalledWith(saved, expect.any(Function)));
  expect(hook.result.current.controller.restored?.selection.frame.outputTimestep).toBe(131);
  await act(async () => { await hook.result.current.controller.snapshots.load(); });
  expect(api.getViewerSnapshot).toHaveBeenCalledOnce();
  expect(opts.open).toHaveBeenCalledOnce();
});

it.each([null, 'other'])('does not auto-open a different saved session on entry %s', async entrySessionId => {
  const opts = options();
  vi.mocked(api.listViewerSnapshots).mockResolvedValue({ items: [{ ...snapshot, sessionId: 'session' }] });
  const hook = renderHook(() => useViewerWorkspace({ ...opts, entrySessionId }));
  await waitFor(() => expect(hook.result.current.controller.ready).toBe(true));
  expect(api.getViewerSnapshot).not.toHaveBeenCalled();
  expect(opts.navigate).not.toHaveBeenCalled();
  expect(opts.open).not.toHaveBeenCalled();
});

it('does not let a delayed entry response replace a later selection', async () => {
  const opts = options();
  vi.mocked(api.listViewerSnapshots).mockResolvedValue({ items: [{ ...snapshot, sessionId: 'session' }] });
  let finish!: (value: api.ViewerSnapshot) => void;
  vi.mocked(api.getViewerSnapshot).mockReturnValue(new Promise(resolve => { finish = resolve; }));
  const hook = renderHook(({ id }) => useViewerWorkspace({ ...opts, entrySessionId: id }), {initialProps:{ id:'session' }});
  await waitFor(() => expect(api.getViewerSnapshot).toHaveBeenCalledOnce());
  hook.rerender({id: 'other'});
  await act(async () => { finish(snapshot); });
  expect(opts.navigate).not.toHaveBeenCalled();
  expect(opts.open).not.toHaveBeenCalled();
});

it.each([null, 'job'])('opens step 131 for an explicit saved tree selection (job %s) after session loading', async jobId => {
  const opts = options();
  const fallback = vi.fn();
  const saved = { ...selection, frame: { ...selection.frame, outputTimestep: 131 } };
  vi.mocked(api.getViewerSnapshot).mockResolvedValue({ ...snapshot, selection: saved });
  vi.mocked(api.listViewerSnapshots).mockResolvedValue({ items: [{ ...snapshot, sessionId: 'session', jobId: 'job' }] });
  const hook = renderHook(props => useViewerWorkspace({ ...opts, ...props }), {
    initialProps: { sessionId: 'first', ready: true },
  });
  await waitFor(() => expect(hook.result.current.controller.ready).toBe(true));
  expect(api.getViewerSnapshot).not.toHaveBeenCalled();
  await act(async () => { await hook.result.current.selectFromTree('session', jobId, fallback); });
  expect(fallback).not.toHaveBeenCalled();
  expect(opts.navigate).toHaveBeenCalledWith('session');
  hook.rerender({sessionId: 'session', ready: false});
  expect(opts.open).not.toHaveBeenCalled();
  hook.rerender({sessionId: 'session', ready: true});
  await waitFor(() => expect(opts.open).toHaveBeenCalledWith(saved, expect.any(Function)));
  expect(hook.result.current.controller.restored?.selection.frame.outputTimestep).toBe(131);
  await act(async () => { await hook.result.current.selectFromTree('session', 'other-job', fallback); });
  expect(fallback).toHaveBeenCalledWith(false);
  expect(api.getViewerSnapshot).toHaveBeenCalledOnce();
  expect(hook.result.current.controller.restored).toBeNull();
});

it.each(['stale', 'changed-job'])('falls back to normal navigation when the tree entry is %s', async reason => {
  const opts = options();
  const fallback = vi.fn();
  vi.mocked(api.listViewerSnapshots).mockResolvedValue({ items: [{ ...snapshot, sessionId: 'session', jobId: 'job' }] });
  vi.mocked(api.getViewerSnapshot).mockResolvedValue(reason === 'stale'
    ? { ...snapshot, status: 'stale', selection: null }
    : { ...snapshot, selection: { ...selection, jobId: 'different-job' } });
  const hook = renderHook(() => useViewerWorkspace(opts));
  await waitFor(() => expect(hook.result.current.controller.ready).toBe(true));
  await act(async () => { await hook.result.current.selectFromTree('session', null, fallback); });
  expect(fallback).toHaveBeenCalledWith(true);
  expect(opts.navigate).not.toHaveBeenCalled();
  expect(opts.open).not.toHaveBeenCalled();
});

it('does not navigate on a late tree response after leaving the workspace', async () => {
  const opts = options();
  const fallback = vi.fn();
  vi.mocked(api.listViewerSnapshots).mockResolvedValue({ items: [{ ...snapshot, sessionId: 'session', jobId: 'job' }] });
  let finish!: (value: api.ViewerSnapshot) => void;
  vi.mocked(api.getViewerSnapshot).mockReturnValue(new Promise(resolve => { finish = resolve; }));
  const hook = renderHook(() => useViewerWorkspace(opts));
  await waitFor(() => expect(hook.result.current.controller.ready).toBe(true));
  let opening!: Promise<void>;
  act(() => { opening = hook.result.current.selectFromTree('session', 'job', fallback); });
  hook.unmount();
  finish(snapshot);
  await opening;
  expect(fallback).not.toHaveBeenCalled();
  expect(opts.navigate).not.toHaveBeenCalled();
});

it('lists only the third saved session, then waits for explicit selection on re-entry', async () => {
  const opts = options();
  const hook = renderHook(({ sessionId }) => useViewerWorkspace({ ...opts, sessionId }), { initialProps: { sessionId: 'first' } });
  await waitFor(() => expect(hook.result.current.controller.ready).toBe(true));
  hook.rerender({sessionId: 'second'});
  hook.rerender({sessionId: 'session'});
  expect(hook.result.current.controller.saved).toBe(false);
  await act(async () => hook.result.current.controller.save('job', frame, [], null));
  expect(api.createViewerSnapshot).toHaveBeenCalledWith('SI view', selection, expect.any(AbortSignal));
  expect(api.saveViewerWorkspace).not.toHaveBeenCalled();
  expect(hook.result.current.controller.saved).toBe(true);
  const items = hook.result.current.controller.snapshots.items;
  expect(items.map(item => item.sessionId)).toEqual(['session']);
  hook.unmount();
  vi.mocked(api.listViewerSnapshots).mockResolvedValue({ items });
  function Surface() {
    const model = useViewerWorkspace({ ...opts, sessionId: 'first' });
    return <ViewerWorkspaceRestoreAction loading={model.loading} snapshots={model.controller.snapshots} />;
  }
  render(<Surface />);
  const open = screen.getByRole('button', {name: '저장한 작업 열기'});
  await waitFor(() => expect(open).toHaveProperty('disabled', false));
  expect(opts.navigate).not.toHaveBeenCalled();
  fireEvent.click(open);
  const item = await screen.findByText('SI view');
  await waitFor(() => expect(item.closest('button')).toHaveProperty('disabled', false));
  fireEvent.click(item);
  await waitFor(() => expect(opts.navigate).toHaveBeenCalledWith('session'));
  expect(api.getViewerSnapshot).toHaveBeenCalledWith('snapshot', expect.any(AbortSignal));
});

it('updates an already saved session by revision and keeps it on conflict', async () => {
  vi.mocked(api.listViewerSnapshots).mockResolvedValue({items: [{ ...snapshot, sessionId: 'session' }]});
  const hook = renderHook(() => useViewerWorkspace(options()));
  await waitFor(() => expect(hook.result.current.controller.saved).toBe(true));
  await act(async () => hook.result.current.controller.save('job', frame, [], null));
  expect(api.updateViewerSnapshot).toHaveBeenCalledWith('snapshot', 1, 'SI view', selection, expect.any(AbortSignal));
  vi.mocked(api.updateViewerSnapshot).mockRejectedValueOnce(new Error('다른 창에서 작업을 저장했습니다.'));
  await act(async () => hook.result.current.controller.save('job', frame, [], null));
  expect(hook.result.current.controller.message).toMatch(/다른 창/);
  expect(hook.result.current.controller.snapshots.items.map(item => item.revision)).toEqual([2]);
  expect(api.createViewerSnapshot).not.toHaveBeenCalled();
});

it('discards a late save response after an account change', async () => {
  let finish!: (value: api.ViewerSnapshot) => void;
  vi.mocked(api.createViewerSnapshot).mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  const hook = renderHook(() => useViewerWorkspace(options()));
  await waitFor(() => expect(hook.result.current.controller.ready).toBe(true));
  let pending!: Promise<void>;
  act(() => { pending = hook.result.current.controller.save('job', frame, [], null); });
  act(() => notifyAuthSessionChanged());
  await act(async () => { finish(snapshot); await pending; });
  expect(hook.result.current.controller.saved).toBe(false);
  expect(hook.result.current.controller.message).toBeNull();
});

it('keeps a board-link restoration while session navigation removes the link query and waits for the stored simulation', async () => {
  const opts = options();
  const hook = renderHook(props => useViewerWorkspace({ ...opts, ...props }), {
    initialProps: { initialSnapshotId: 'snapshot' as string | null, ready: false as boolean,
      sessionId: null as string | null, simulationId: null as string | null },
  });
  await waitFor(() => expect(opts.navigate).toHaveBeenCalledWith('session'));
  expect(opts.open).not.toHaveBeenCalled();
  hook.rerender({ initialSnapshotId: null, ready: true, sessionId: 'session', simulationId: 'simulation' });
  await waitFor(() => expect(opts.open).toHaveBeenCalledWith(selection, expect.any(Function)));
  expect(api.getViewerSnapshot).toHaveBeenCalledOnce();
  expect(hook.result.current.controller.restored?.selection).toEqual(selection);
});
