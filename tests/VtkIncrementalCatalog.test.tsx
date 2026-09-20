import type { ReactNode } from 'react';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { VtkRequestCache, VtkRequestCacheProvider } from '@/components/simulation/viewer/VtkRequestCache';
import { useVtkTimestepCache } from '@/components/simulation/viewer/useVtkTimestepCache';
import { notifyAuthSessionChanged } from '@/lib/authSessionEvents';
import type { VtkResultDataSource } from '@/components/simulation/viewer/vtkResultDataSource';
import type { ResultFieldTimestepContentResponse } from '@/lib/api/results';
import { vtkBackgroundLoadPolicy } from '@/components/simulation/viewer/vtkBackgroundLoadPolicy';

afterEach(() => { cleanup(); notifyAuthSessionChanged(); vi.restoreAllMocks(); });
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

it('loads at most four automatic neighbors from a 1000-step catalog and does not repeat failures on render', async () => {
  vi.spyOn(VtkRequestCache.prototype, 'canPersistMoreContent').mockReturnValue(true);
  const { source, wrapper } = fixture(Array.from({ length: 1000 }, (_, index) => index * 160));
  const hook = renderHook(() => useVtkTimestepCache({ resultId: 'r', fieldName: 'SI' }), { wrapper });
  await waitFor(() => expect(source.getContent).toHaveBeenCalledTimes(5));
  await waitFor(() => expect(hook.result.current.loadingTimesteps).toEqual([]));
  for (let i = 0; i < 100; i++) hook.rerender();
  expect(vi.mocked(source.getContent).mock.calls.map(call => call[2]).sort((a, b) => a - b)).toEqual([0, 160, 320, 480, 640]);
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
