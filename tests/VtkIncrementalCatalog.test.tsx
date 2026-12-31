import { StrictMode, type ReactNode } from 'react';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { VtkRequestCache, VtkRequestCacheProvider } from '@/components/simulation/viewer/VtkRequestCache';
import * as cacheModule from '@/components/simulation/viewer/VtkRequestCache';
import { useVtkTimestepCache } from '@/components/simulation/viewer/useVtkTimestepCache';
import { notifyAuthSessionChanged } from '@/lib/authSessionEvents';
import type { VtkResultDataSource } from '@/components/simulation/viewer/vtkResultDataSource';
import type { ResultFieldTimestepContentResponse } from '@/lib/api/results';
import { vtkBackgroundLoadPolicy } from '@/components/simulation/viewer/vtkBackgroundLoadPolicy';
import { refreshVisualization } from '@/components/simulation/viewer/visualizationRefresh';

afterEach(() => { cleanup(); notifyAuthSessionChanged(); vi.restoreAllMocks(); });

it('manual site refresh discovers added labels even when the count endpoint is stale', async () => {
  const { source, wrapper } = fixture([0]);
  const hook = renderHook(() => useVtkTimestepCache({ resultId: 'r', fieldName: 'SI', currentOnly: true }), { wrapper });
  await waitFor(() => expect(hook.result.current.timesteps).toEqual([0]));
  vi.mocked(source.listTimestepLabels).mockResolvedValue([0, 160, 320]);
  // Old button path: count remains 1, so the new files are never queried.
  await act(async () => { await hook.result.current.refreshMetadata({ revalidateTimes: true }); });
  expect(hook.result.current.timesteps).toEqual([0]);
  await act(async () => { await refreshVisualization('r'); });
  expect(hook.result.current.timesteps).toEqual([0, 160, 320]);
  expect(hook.result.current.totalTimesteps).toBe(3);
  expect(hook.result.current.currentTimestep).toBe(0);
});
function content(timestep: number): ResultFieldTimestepContentResponse {
  return { field: 'SI', timestep, physical_time: timestep, physical_time_unit: 's', filename: 'frame.vtr',
    content: '<VTKFile/>', content_encoding: 'utf-8', media_type: 'application/xml', size_bytes: 10, piece_files: [], total_piece_files: 0 };
}
function fixture(labels: number[]) {
  const source: VtkResultDataSource = {
    listTimesteps: vi.fn(async () => ({ total_timesteps: labels.length })),
    listTimestepLabels: vi.fn(async () => labels),
    getContent: vi.fn(async (_result, _field, timestep) => content(timestep)),
  };
  const wrapper = ({ children }: { children: ReactNode }) => <VtkRequestCacheProvider dataSource={source}>{children}</VtkRequestCacheProvider>;
  return { source, wrapper };
}

it('keeps saved step 131 through a StrictMode effect replay and the first catalog', async () => {
  const { wrapper: Cache } = fixture([0, 131, 262]);
  const wrapper = ({ children }: { children: ReactNode }) => <StrictMode><Cache>{children}</Cache></StrictMode>;
  const hook = renderHook(() => useVtkTimestepCache({
    resultId: 'r', fieldName: 'SI', initialTimestep: 131, currentOnly: true,
  }), { wrapper });
  await waitFor(() => expect(hook.result.current.catalogReady).toBe(true));
  expect(hook.result.current.currentTimestep).toBe(131);
  await waitFor(() => expect(hook.result.current.currentContent?.timestep).toBe(131));
});

it('loads a confirmed selection while count and files discovery are unresolved', async () => {
  const { source, wrapper } = fixture([160, 320]);
  let finish!: (value: { total_timesteps: number }) => void;
  vi.mocked(source.listTimesteps).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const hook = renderHook(() => useVtkTimestepCache({ resultId: 'r', fieldName: 'SI', initialTimestep: 320, currentOnly: true }), { wrapper });
  await waitFor(() => expect(hook.result.current.currentContent?.timestep).toBe(320));
  expect(hook.result.current.catalogReady).toBe(false);
  expect(source.listTimestepLabels).not.toHaveBeenCalled();
  expect(source.getContent).toHaveBeenCalledTimes(1);
  await act(async () => finish({ total_timesteps: 2 }));
  await waitFor(() => expect(hook.result.current.catalogReady).toBe(true));
  expect(source.getContent).toHaveBeenCalledTimes(1);
});

it('starts at a returned sparse label before completion and keeps it when an earlier label arrives', async () => {
  const { source, wrapper } = fixture([0, 160, 320]);
  let page!: (labels: number[]) => void;
  let finish!: (labels: number[]) => void;
  vi.mocked(source.listTimestepLabels).mockImplementation((_r, _f, _count, options) => {
    page = options!.onPage!;
    return new Promise(resolve => { finish = resolve; });
  });
  const hook = renderHook(() => useVtkTimestepCache({ resultId: 'r', fieldName: 'SI', currentOnly: true }), { wrapper });
  await waitFor(() => expect(page).toBeTypeOf('function'));
  expect(source.getContent).not.toHaveBeenCalled(); // count alone never invents labels
  act(() => page([320, 160]));
  await waitFor(() => expect(hook.result.current.currentContent?.timestep).toBe(160));
  expect(hook.result.current.catalogReady).toBe(false);
  await act(async () => finish([0, 160, 320]));
  await waitFor(() => expect(hook.result.current.catalogReady).toBe(true));
  expect(hook.result.current.currentTimestep).toBe(160);
  expect(source.getContent).toHaveBeenCalledTimes(1);
});

it('retains a discovered frame when a later files page fails', async () => {
  const { source, wrapper } = fixture([160, 320]);
  let fail!: (error: Error) => void;
  vi.mocked(source.listTimestepLabels).mockImplementation((_r, _f, _count, options) => {
    options!.onPage!([160]);
    return new Promise((_resolve, reject) => { fail = reject; });
  });
  const hook = renderHook(() => useVtkTimestepCache({ resultId: 'r', fieldName: 'SI', currentOnly: true }), { wrapper });
  await waitFor(() => expect(hook.result.current.currentContent?.timestep).toBe(160));
  await act(async () => fail(new Error('page 2 failed')));
  expect(hook.result.current.metadataError).toBeInstanceOf(Error);
  expect(hook.result.current.catalogReady).toBe(false);
  expect(hook.result.current.currentContent?.timestep).toBe(160);
  expect(source.getContent).toHaveBeenCalledTimes(1);
});

it('keeps a user selection made during discovery instead of reverting to the restored timestep', async () => {
  const { source, wrapper } = fixture([0, 160, 320]);
  let finish!: (labels: number[]) => void;
  vi.mocked(source.listTimestepLabels).mockImplementation((_r, _f, _count, options) => {
    options!.onPage!([160, 320]);
    return new Promise(resolve => { finish = resolve; });
  });
  const hook = renderHook(() => useVtkTimestepCache({ resultId: 'r', fieldName: 'SI', initialTimestep: 160, currentOnly: true }), { wrapper });
  await waitFor(() => expect(hook.result.current.timesteps).toEqual([160, 320]));
  act(() => hook.result.current.setCurrentTimestep(320));
  await waitFor(() => expect(hook.result.current.currentContent?.timestep).toBe(320));
  await act(async () => finish([0, 160, 320]));
  expect(hook.result.current.currentTimestep).toBe(320);
});

it('does not apply an old discovery page after result selection changes', async () => {
  const { source, wrapper } = fixture([160]);
  let oldPage!: (labels: number[]) => void;
  let finish!: (labels: number[]) => void;
  vi.mocked(source.listTimestepLabels).mockImplementationOnce((_r, _f, _count, options) => {
    oldPage = options!.onPage!;
    return new Promise(resolve => { finish = resolve; });
  });
  const hook = renderHook(({ id }) => useVtkTimestepCache({ resultId: id, fieldName: 'SI', currentOnly: true }), { wrapper, initialProps: { id: 'old' } });
  await waitFor(() => expect(oldPage).toBeTypeOf('function'));
  hook.rerender({ id: 'new' });
  await waitFor(() => expect(hook.result.current.currentContent?.timestep).toBe(160));
  await act(async () => { oldPage([999]); finish([999]); });
  expect(hook.result.current.timesteps).toEqual([160]);
  expect(vi.mocked(source.getContent).mock.calls.every(call => call[0] === 'new')).toBe(true);
});

it('warms the entire 1000-step catalog without repeating cached work on render', async () => {
  vi.spyOn(VtkRequestCache.prototype, 'canPersistMoreContent').mockReturnValue(true);
  const useStats = cacheModule.useVtkRequestCacheStats;
  vi.spyOn(cacheModule, 'useVtkRequestCacheStats').mockImplementation(cache => ({
    ...useStats(cache), persistentReady: true, persistentAvailable: true,
  }));
  const { source, wrapper } = fixture(Array.from({ length: 1000 }, (_, index) => index * 160));
  const hook = renderHook(() => useVtkTimestepCache({ resultId: 'r', fieldName: 'SI' }), { wrapper });
  await waitFor(() => expect(source.getContent).toHaveBeenCalledTimes(1000));
  await waitFor(() => expect(hook.result.current.loadingTimesteps).toEqual([]));
  for (let i = 0; i < 100; i++) hook.rerender();
  expect(vi.mocked(source.getContent).mock.calls.map(call => call[2])).toEqual(Array.from({ length: 1000 }, (_, i) => i * 160));
});

it.each([
  ['previous-first', [480, 320, 160, 0, 640, 800, 960]],
  ['next-first', [480, 640, 800, 960, 320, 160, 0]],
  ['alternating', [480, 320, 640, 160, 800, 0, 960]],
] as const)('warms every step in %s order', async (cacheStrategy, expected) => {
  vi.spyOn(VtkRequestCache.prototype, 'canPersistMoreContent').mockReturnValue(true);
  const useStats = cacheModule.useVtkRequestCacheStats;
  vi.spyOn(cacheModule, 'useVtkRequestCacheStats').mockImplementation(cache => ({
    ...useStats(cache), persistentReady: true, persistentAvailable: true,
  }));
  const { source, wrapper } = fixture([0, 160, 320, 480, 640, 800, 960]);
  renderHook(() => useVtkTimestepCache({ resultId: 'r', fieldName: 'SI', initialTimestep: 480, cacheStrategy }), { wrapper });
  await waitFor(() => expect(source.getContent).toHaveBeenCalledTimes(7));
  expect(vi.mocked(source.getContent).mock.calls.map(call => call[2])).toEqual(expected);
});

it('stops whole-catalog warming when persistent capacity is exhausted', async () => {
  const { source, wrapper } = fixture(Array.from({ length: 20 }, (_, i) => i * 160));
  vi.spyOn(VtkRequestCache.prototype, 'canPersistMoreContent').mockImplementation(() => vi.mocked(source.getContent).mock.calls.length < 6);
  const useStats = cacheModule.useVtkRequestCacheStats;
  vi.spyOn(cacheModule, 'useVtkRequestCacheStats').mockImplementation(cache => ({
    ...useStats(cache), persistentReady: true, persistentAvailable: true,
  }));
  const hook = renderHook(() => useVtkTimestepCache({ resultId: 'r', fieldName: 'SI' }), { wrapper });
  await waitFor(() => expect(source.getContent).toHaveBeenCalledTimes(6));
  for (let i = 0; i < 10; i++) hook.rerender();
  expect(source.getContent).toHaveBeenCalledTimes(6);
});

it('keeps the complete catalog during partial refresh, then invalidates changed content only', async () => {
  const { source, wrapper } = fixture([0, 160]);
  let size = 10;
  vi.mocked(source.listTimestepLabels).mockImplementation(async (_r, _f, _total, options) => {
    options?.onCompleteFiles?.([0, 160].map(timestep => ({ fileId: String(timestep), name: `${timestep}.vtr`,
      type: 'output' as const, fieldName: 'SI', timestep, sizeBytes: timestep === 0 ? size : 10 })));
    return [0, 160];
  });
  const hook = renderHook(() => useVtkTimestepCache({ resultId: 'r', fieldName: 'SI', currentOnly: true }), { wrapper });
  await waitFor(() => expect(hook.result.current.currentContent).not.toBeNull());
  expect(source.getContent).toHaveBeenCalledTimes(1);
  size = 11;
  let finish!: () => void;
  const prior = vi.mocked(source.listTimestepLabels).getMockImplementation()!;
  vi.mocked(source.listTimestepLabels).mockImplementationOnce(async (...args) => {
    args[3]?.onPage?.([160]);
    await new Promise<void>(resolve => { finish = resolve; });
    return prior(...args);
  });
  let refreshing!: Promise<void>;
  act(() => { refreshing = hook.result.current.refreshMetadata({ forceLabelRefresh: true, silent: true }); });
  await waitFor(() => expect(finish).toBeTypeOf('function'));
  expect(hook.result.current.timesteps).toEqual([0, 160]);
  expect(hook.result.current.currentTimestep).toBe(0);
  await act(async () => { finish(); await refreshing; });
  await waitFor(() => expect(source.getContent).toHaveBeenCalledTimes(2));
  expect(vi.mocked(source.getContent).mock.calls.map(call => call[2])).toEqual([0, 0]);
});

it('allows explicit demand after an automatic failure without an automatic retry cycle', async () => {
  vi.spyOn(VtkRequestCache.prototype, 'canPersistMoreContent').mockReturnValue(true);
  const { source, wrapper } = fixture([0, 160, 320]);
  vi.mocked(source.getContent).mockImplementation(async (_r, _f, step, params) => {
    if (step === 160 && params?.priority === 'low') throw new Error('503');
    return content(step);
  });
  const hook = renderHook(() => useVtkTimestepCache({ resultId: 'r', fieldName: 'SI' }), { wrapper });
  await waitFor(() => expect(source.getContent).toHaveBeenCalledTimes(2));
  for (let i = 0; i < 100; i++) hook.rerender();
  expect(source.getContent).toHaveBeenCalledTimes(2);
  act(() => hook.result.current.setCurrentTimestep(160));
  await waitFor(() => expect(hook.result.current.currentContent?.timestep).toBe(160));
  const calls = vi.mocked(source.getContent).mock.calls.filter(call => call[2] === 160);
  expect(calls.map(call => call[3]?.priority)).toEqual(['low', 'high']);
});

it('bounds automatic admission across independent cache providers', async () => {
  const { source } = fixture([0]);
  const finish: Array<() => void> = [];
  vi.mocked(source.getContent).mockImplementation(async (_r, _f, timestep) => {
    await new Promise<void>(resolve => { finish.push(resolve); }); return content(timestep);
  });
  const caches = Array.from({ length: 7 }, () => new VtkRequestCache(undefined, undefined, source));
  const requests = caches.map((cache, index) => cache.getContent('r', `field-${index}`, 0,
    { priority: 'low', cachePriority: 'background' }).catch(error => error));
  await waitFor(() => expect(source.getContent).toHaveBeenCalledTimes(1));
  for (let i = 0; i < 4; i++) {
    await waitFor(() => expect(finish).toHaveLength(1));
    finish.shift()!();
  }
  const results = await Promise.all(requests);
  expect(source.getContent).toHaveBeenCalledTimes(4);
  expect(results.filter(value => value instanceof Error)).toHaveLength(3);
  caches.forEach(cache => cache.clear());
});

it('does not recreate automatic history in a new session when an old transport settles', async () => {
  const { source } = fixture([160]);
  let finish!: () => void;
  vi.mocked(source.getContent).mockImplementation(async () => {
    await new Promise<void>(resolve => { finish = resolve; }); return content(160);
  });
  const cache = new VtkRequestCache(undefined, undefined, source);
  const request = cache.getContent('r', 'SI', 160, { priority: 'low' }).catch(error => error);
  await waitFor(() => expect(finish).toBeTypeOf('function'));
  notifyAuthSessionChanged(); finish();
  expect(await request).toMatchObject({ name: 'AbortError' });
  expect(vtkBackgroundLoadPolicy.canStart('r', 'SI', 160)).toBe(true);
  cache.clear();
});
