import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import * as api from '@/lib/api/workbenchState';
import { publishWorkspaceExperiment } from '@/lib/api/workspaceExperiment';
import { notifyAuthSessionChanged } from '@/lib/authSessionEvents';
import { useViewerWorkspace } from '@/components/simulation/workbench/state/useViewerWorkspace';
import { ViewerWorkspaceRestoreAction } from '@/components/simulation/workbench/state/ViewerWorkspaceRestoreAction';

vi.mock('@/lib/api/workbenchState', () => ({ getViewerWorkspace: vi.fn(), saveViewerWorkspace: vi.fn(), createViewerSnapshot: vi.fn(), getViewerSnapshot: vi.fn(), listViewerSnapshots: vi.fn() }));
vi.mock('@/lib/api/workspaceExperiment', () => ({ publishWorkspaceExperiment: vi.fn() }));
const frame = { resultId: 'result', fieldName: 'SI', outputTimestep: 10, contentVersion: 'a'.repeat(64), physicalTime: null, sourceKind: 'original' as const, arrayAssociation: 'point' as const, component: 'scalar' as const };
const selection: api.ViewerWorkspaceSelection = { sessionId: 'session', simulationId: 'simulation', jobId: 'job', frame: { resultId: 'result', fieldName: 'SI', outputTimestep: 10, expectedContentVersion: frame.contentVersion, expectedPhysicalTime: null, arrayAssociation: 'point', component: 'scalar' }, tools: [], indexRegion: null };
const workspace: api.ViewerWorkspace = { schemaVersion: 'pfm.viewer_workspace.v1', revision: 0, updatedAt: null, status: 'empty', selection: null, message: null };
const snapshot: api.ViewerSnapshot = { ...workspace, status: 'current', snapshotId: 'snapshot', name: 'SI view', revision: 1, updatedAt: '2026-12-19T00:00:00Z', selection };
const options = () => ({ initialSessionId: null, sessionId: 'session', simulationId: 'simulation', ready: true, navigate: vi.fn(), open: vi.fn().mockResolvedValue(undefined) });
beforeEach(() => {
  vi.resetAllMocks(); notifyAuthSessionChanged();
  vi.mocked(api.getViewerWorkspace).mockResolvedValue(workspace);
  vi.mocked(api.saveViewerWorkspace).mockResolvedValue({ ...workspace, revision: 1, status: 'current', selection });
  vi.mocked(api.createViewerSnapshot).mockResolvedValue(snapshot);
  vi.mocked(api.listViewerSnapshots).mockResolvedValue({ items: [snapshot] });
  vi.mocked(api.getViewerSnapshot).mockResolvedValue(snapshot);
  vi.mocked(publishWorkspaceExperiment).mockResolvedValue({ rowId: 'row' } as never);
});
afterEach(cleanup);

it('saves last view and durable snapshot, publishes its link, then lists and opens the exact saved source', async () => {
  const opts = options();
  function Surface() {
    const model = useViewerWorkspace(opts);
    return <><button disabled={!model.controller.ready} onClick={() => void model.controller.save('job', frame, [], null)}>save</button>
      <p data-testid="message">{model.controller.message}</p>
      <ViewerWorkspaceRestoreAction isMobilePresentation loading={model.loading} saving={model.controller.saving} message={model.controller.message}
        workspaceStatus={model.controller.workspaceStatus} snapshots={model.controller.snapshots} onRestore={model.restore} /></>;
  }
  render(<Surface />);
  await waitFor(() => expect(screen.getByText('save').hasAttribute('disabled')).toBe(false));
  fireEvent.click(screen.getByText('save'));
  await waitFor(() => expect(screen.getByTestId('message').textContent).toContain('실험 게시판에 등록했습니다'));
  expect(publishWorkspaceExperiment).toHaveBeenCalledWith(snapshot, selection, window.location.origin, expect.any(AbortSignal));
  fireEvent.click(screen.getByRole('button', { name: '저장한 작업 열기' }));
  await screen.findByText('SI view');
  expect(opts.open).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: '이 작업 열기' }));
  await waitFor(() => expect(opts.open).toHaveBeenCalledWith(selection, expect.any(Function)));
  expect(api.getViewerSnapshot).toHaveBeenCalledWith('snapshot', expect.any(AbortSignal));
});

it('reports board failure as partial success and preserves the saved workspace without automatic retries', async () => {
  vi.mocked(publishWorkspaceExperiment).mockRejectedValue(new Error('network unavailable'));
  const hook = renderHook(() => useViewerWorkspace(options()));
  await waitFor(() => expect(hook.result.current.controller.ready).toBe(true));
  await act(async () => { await hook.result.current.controller.save('job', frame, [], null); });
  expect(hook.result.current.workspace?.revision).toBe(1);
  expect(hook.result.current.controller.message).toContain('개인 작업은 저장됐지만');
  expect(publishWorkspaceExperiment).toHaveBeenCalledOnce();
});

it('does not publish after a revision conflict or after the authenticated account changes', async () => {
  vi.mocked(api.saveViewerWorkspace).mockRejectedValue(new Error('revision conflict'));
  const hook = renderHook(() => useViewerWorkspace(options()));
  await waitFor(() => expect(hook.result.current.controller.ready).toBe(true));
  await act(async () => { await hook.result.current.controller.save('job', frame, [], null); });
  expect(api.createViewerSnapshot).not.toHaveBeenCalled(); expect(publishWorkspaceExperiment).not.toHaveBeenCalled();
  vi.mocked(api.saveViewerWorkspace).mockResolvedValue({ ...workspace, revision: 1 });
  let finish!: (value: api.ViewerSnapshot) => void;
  vi.mocked(api.createViewerSnapshot).mockReturnValue(new Promise(resolve => { finish = resolve; }));
  let pending!: Promise<void>;
  await act(async () => { pending = hook.result.current.controller.save('job', frame, [], null); });
  act(() => notifyAuthSessionChanged());
  await act(async () => { finish(snapshot); await pending; });
  expect(publishWorkspaceExperiment).not.toHaveBeenCalled();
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
