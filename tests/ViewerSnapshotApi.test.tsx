import { afterEach, expect, it, vi } from 'vitest';
import { apiRequest } from '@/lib/apiClient';
import { createViewerSnapshot, deleteViewerSnapshot, getViewerSnapshot, listViewerSnapshots, updateViewerSnapshot, type ViewerWorkspaceSelection } from '@/lib/api/workbenchState';

vi.mock('@/lib/apiClient', () => ({ apiRequest: vi.fn().mockResolvedValue(undefined) }));
afterEach(() => vi.clearAllMocks());
const selection: ViewerWorkspaceSelection = { sessionId: 'session', simulationId: 'sim', jobId: 'job', tools: [], indexRegion: null,
  frame: { resultId: 'result', fieldName: 'SI', outputTimestep: 1, arrayAssociation: 'point', component: 0, expectedContentVersion: 'a'.repeat(64), expectedPhysicalTime: null } };

it('uses the confirmed metadata/read routes and request cancellation', async () => {
  const controller = new AbortController();
  await listViewerSnapshots(controller.signal);
  expect(apiRequest).toHaveBeenLastCalledWith('/api/v1/workbench-states/viewer/snapshots', { cache: 'no-store', signal: controller.signal, timeoutMs: 60_000 });
  await getViewerSnapshot('id/escaped', controller.signal);
  expect(apiRequest).toHaveBeenLastCalledWith('/api/v1/workbench-states/viewer/snapshots/id%2Fescaped', { cache: 'no-store', signal: controller.signal, timeoutMs: 60_000 });
});

it('creates independently and includes the exact observed revision for updates/deletes', async () => {
  const signal = new AbortController().signal;
  await createViewerSnapshot('view', selection, signal);
  expect(apiRequest).toHaveBeenLastCalledWith('/api/v1/workbench-states/viewer/snapshots', { method: 'POST', body: JSON.stringify({ name: 'view', selection }), signal, timeoutMs: 60_000 });
  await updateViewerSnapshot('id', 7, 'view', selection, signal);
  expect(apiRequest).toHaveBeenLastCalledWith('/api/v1/workbench-states/viewer/snapshots/id', { method: 'PUT', body: JSON.stringify({ expectedRevision: 7, name: 'view', selection }), signal, timeoutMs: 60_000 });
  await deleteViewerSnapshot('id', 8, signal);
  expect(apiRequest).toHaveBeenLastCalledWith('/api/v1/workbench-states/viewer/snapshots/id?expectedRevision=8', { method: 'DELETE', signal, timeoutMs: 60_000 });
});
