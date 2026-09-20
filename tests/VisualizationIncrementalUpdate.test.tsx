import { afterEach, expect, it, vi } from 'vitest';
import { PhysicalTimeCatalogStore, getPhysicalTimeCatalogStore } from '@/components/simulation/viewer/physicalTimeCatalogStore';
import { ResultOutputUpdateCoordinator } from '@/components/simulation/viewer/resultOutputUpdateCoordinator';
import { runAutomaticContent, vtkBackgroundLoadPolicy as policy } from '@/components/simulation/viewer/vtkBackgroundLoadPolicy';
import { notifyAuthSessionChanged } from '@/lib/authSessionEvents';
import type { ResultEvent } from '@/lib/api/resourceEvents';
import { ApiError } from '@/lib/apiClient';

afterEach(() => { notifyAuthSessionChanged(); vi.useRealTimers(); });
const settle = async () => { for (let i = 0; i < 15; i++) await Promise.resolve(); };
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}
function output(sequence: number, sizes = [10, 20], partial = false, field = 'SI'): ResultEvent {
  return { type: 'updated', channel: 'outputs', sequence, resourceId: 'result', occurredAt: '', data: {
    filesByField: { [field]: { page: 1, hasNext: partial, total: partial ? 100 : sizes.length,
      items: sizes.map((sizeBytes, timestep) => ({ fileId: String(timestep), name: `${timestep}.vtr`,
        type: 'output', fieldName: field, timestep, sizeBytes })) } },
  } } as ResultEvent;
}

it('retains known unavailable times and successful values through growth and reactivation', async () => {
  const store = new PhysicalTimeCatalogStore();
  const load = vi.fn(async (timestep: number) => ({ physicalTime: timestep === 0 ? null : timestep, physicalTimeUnit: 's' as const }));
  store.setCatalog([0, 160]);
  const release = store.activate(load);
  await settle();
  store.setCatalog([0, 160, 320]);
  await settle(); release();
  const releaseAgain = store.activate(load);
  await settle();
  expect(load.mock.calls.map(call => call[0])).toEqual([0, 160, 320]);
  expect(store.getSnapshot().completedTimesteps).toBe(3);
  expect(store.getSnapshot().entries).toHaveLength(2);
  releaseAgain(); store.dispose();
});

it('keeps the previous time during refresh, rejects obsolete content and accepts a time-only edit', async () => {
  const store = new PhysicalTimeCatalogStore();
  store.setCatalog([160]);
  store.accept(160, { physicalTime: 1, physicalTimeUnit: 's' }, 0);
  store.invalidate();
  store.accept(160, { physicalTime: 99, physicalTimeUnit: 's' }, 0);
  expect(store.getSnapshot().entries[0].physicalTime).toBe(1);
  expect(store.getSnapshot().stale).toBe(true);
  const release = store.activate(async () => ({ physicalTime: 2000, physicalTimeUnit: 'ms' }));
  await settle();
  expect(store.getSnapshot().entries[0].physicalTime).toBe(2);
  expect(store.getSnapshot().stale).toBe(false);
  release(); store.dispose();
});

it('stops a failed pass across reactivation and preserves old values until explicit invalidation', async () => {
  const store = new PhysicalTimeCatalogStore();
  store.setCatalog([160]); store.accept(160, { physicalTime: 1, physicalTimeUnit: 's' }, 0); store.invalidate();
  const load = vi.fn().mockRejectedValue(new Error('503'));
  const release = store.activate(load); await settle(); release();
  const releaseAgain = store.activate(load); await settle();
  expect(load).toHaveBeenCalledTimes(1);
  expect(store.getSnapshot()).toMatchObject({ status: 'ready', stale: true });
  expect(store.getSnapshot().entries[0].physicalTime).toBe(1);
  load.mockResolvedValue({ physicalTime: 2, physicalTimeUnit: 's' });
  store.invalidate(); await settle();
  expect(store.getSnapshot().entries[0].physicalTime).toBe(2);
  releaseAgain(); store.dispose();
});

it('loads only the current mobile time and exits loading despite missing offscreen times', async () => {
  const store = new PhysicalTimeCatalogStore(); store.setCatalog([0, 160, 320]);
  const load = vi.fn(async () => ({ physicalTime: 1, physicalTimeUnit: 's' as const }));
  const release = store.activate(load, 160); await settle();
  expect(load.mock.calls).toHaveLength(1);
  expect(store.getSnapshot().status).toBe('ready');
  expect(store.getSnapshot().values.map(item => item.timestep)).toEqual([160]);
  release(); store.dispose();
});

it('does not restart at the first timestep after an event during a pass', async () => {
  const store = new PhysicalTimeCatalogStore(); store.setCatalog([0, 160, 320]);
  const first = deferred<{ physicalTime: number; physicalTimeUnit: 's' }>();
  const load = vi.fn(async (key: number) => key === 0 && load.mock.calls.length === 1
    ? first.promise : { physicalTime: key, physicalTimeUnit: 's' as const });
  const release = store.activate(load);
  store.invalidate(); first.resolve({ physicalTime: 0, physicalTimeUnit: 's' }); await settle();
  expect(load.mock.calls.map(call => call[0])).toEqual([0, 160, 320, 0]);
  release(); store.dispose();
});

it('isolates auth sessions and rejects results from disposed stores', () => {
  const old = getPhysicalTimeCatalogStore('r', 'SI'); old.setCatalog([160]);
  notifyAuthSessionChanged(); old.accept(160, { physicalTime: 9, physicalTimeUnit: 's' }, 0);
  const next = getPhysicalTimeCatalogStore('r', 'SI');
  expect(next).not.toBe(old); expect(old.getSnapshot().values).toEqual([]);
  expect(next.getSnapshot().values).toEqual([]);
});

it('finishes a slow time pass before one accumulated event revalidation', async () => {
  const store = new PhysicalTimeCatalogStore(); store.setCatalog([0, 160]);
  const pending = deferred<{ physicalTime: number; physicalTimeUnit: 's' }>();
  const load = vi.fn(async (key: number) => load.mock.calls.length === 1 ? pending.promise
    : { physicalTime: key, physicalTimeUnit: 's' as const });
  const release = store.activate(load);
  for (let i = 0; i < 20; i++) store.revalidate();
  pending.resolve({ physicalTime: 0, physicalTimeUnit: 's' }); await settle();
  expect(load.mock.calls.map(call => call[0])).toEqual([0, 160, 0, 160]);
  expect(store.getSnapshot()).toMatchObject({ status: 'ready', stale: false });
  release(); store.dispose();
});

it('blocks all automatic fields on authorization errors until the auth session changes', () => {
  policy.start('r', 'SI', 160);
  policy.finish('r', 'SI', 160, new ApiError(403, { error: { code: 'FORBIDDEN', message: 'denied' } }));
  policy.demandSucceeded('r', 'SI', 0);
  expect(policy.canStart('other', 'PF', 0)).toBe(false);
  notifyAuthSessionChanged(); expect(policy.canStart('other', 'PF', 0)).toBe(true);
});

it('coalesces 20 events, unions changes and schedules one follow-up after an in-flight burst', async () => {
  vi.useFakeTimers();
  const invalidate = vi.fn(); const pending = deferred<void>();
  const refresh = vi.fn().mockReturnValueOnce(pending.promise).mockResolvedValue(undefined);
  const coordinator = new ResultOutputUpdateCoordinator(invalidate);
  coordinator.add({ refresh, onError: vi.fn() });
  coordinator.receive(output(0), 'SI');
  for (let i = 1; i <= 20; i++) coordinator.receive(output(i, i === 1 ? [11, 20] : [11, 21]), 'SI');
  await vi.advanceTimersByTimeAsync(250);
  expect(refresh).toHaveBeenCalledTimes(1);
  expect(refresh.mock.calls[0][0].changed.sort()).toEqual([0, 1]);
  for (let i = 21; i <= 40; i++) coordinator.receive(output(i), 'SI');
  await vi.advanceTimersByTimeAsync(5000); expect(refresh).toHaveBeenCalledTimes(1);
  pending.resolve(); await settle(); await vi.advanceTimersByTimeAsync(250);
  expect(refresh).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(60000); expect(refresh).toHaveBeenCalledTimes(2);
  expect(invalidate).toHaveBeenCalledTimes(2); coordinator.close();
});

it('revalidates equal-size events but ignores other fields and never deletes from a partial page', async () => {
  vi.useFakeTimers(); const invalidate = vi.fn(); const refresh = vi.fn().mockResolvedValue(undefined);
  const coordinator = new ResultOutputUpdateCoordinator(invalidate);
  coordinator.add({ refresh, onError: vi.fn() });
  coordinator.receive(output(1), 'SI'); await vi.advanceTimersByTimeAsync(250);
  coordinator.receive(output(2, [15], true), 'SI'); await vi.advanceTimersByTimeAsync(1000);
  expect(refresh.mock.calls[1][0]).toEqual({ changed: [0], removed: [] });
  coordinator.receive(output(3, [15], true), 'SI'); await vi.advanceTimersByTimeAsync(1000);
  expect(invalidate).toHaveBeenCalledTimes(3);
  coordinator.receive(output(4, [10], false, 'PF'), 'SI'); await vi.advanceTimersByTimeAsync(2000);
  expect(invalidate).toHaveBeenCalledTimes(3);
  coordinator.resetConnection(); await vi.advanceTimersByTimeAsync(250);
  expect(invalidate).toHaveBeenCalledTimes(4); coordinator.close();
});

it('blocks repeated failed/cancelled automatic work while allowing demand recovery', () => {
  expect(policy.start('r', 'SI', 160)).toBe(true); policy.finish('r', 'SI', 160, new Error('503'));
  for (let i = 0; i < 100; i++) expect(policy.canStart('r', 'SI', 160)).toBe(false);
  policy.changed('r', 'SI', [320]);
  expect(policy.canStart('r', 'SI', 160)).toBe(false);
  policy.demandSucceeded('r', 'SI', 0);
  expect(policy.canStart('r', 'SI', 160)).toBe(false);
  expect(policy.start('r', 'SI', 320)).toBe(true);
  policy.finish('r', 'SI', 320, new DOMException('cancelled', 'AbortError'));
  expect(policy.canStart('r', 'SI', 320)).toBe(false);
  policy.changed('r', 'SI', [160]); expect(policy.canStart('r', 'SI', 160)).toBe(true);
});

it('enforces one automatic transport and four waiting requests across callers', async () => {
  const first = deferred<number>(); const load = vi.fn(async () => 2);
  const controller = new AbortController();
  const active = runAutomaticContent(controller.signal, () => first.promise);
  const queued = Array.from({ length: 4 }, () => runAutomaticContent(controller.signal, load));
  await expect(runAutomaticContent(controller.signal, load)).rejects.toMatchObject({ status: 429 });
  expect(load).not.toHaveBeenCalled(); first.resolve(1);
  expect(await active).toBe(1); expect(await Promise.all(queued)).toEqual([2, 2, 2, 2]);
});

it('removes cancelled queued work without running its transport', async () => {
  const first = deferred<void>(); const active = runAutomaticContent(new AbortController().signal, () => first.promise);
  const controller = new AbortController(); const load = vi.fn(async () => 1);
  const queued = runAutomaticContent(controller.signal, load);
  controller.abort(); await expect(queued).rejects.toMatchObject({ name: 'AbortError' });
  first.resolve(); await active; expect(load).not.toHaveBeenCalled();
});
