import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useSimulationJobResults } from '@/components/simulation/sessions/useSimulationJobResults';
import { listSimulationJobs } from '@/lib/api/jobs';
import { listSimulationResults } from '@/lib/api/results';

vi.mock('@/lib/api/jobs', () => ({ listSimulationJobs: vi.fn() }));
vi.mock('@/lib/api/results', () => ({ listSimulationResults: vi.fn() }));
vi.mock('@/lib/api/resourceEvents', () => ({ subscribeSimulationEvents: () => ({ cleanup: vi.fn() }) }));
afterEach(() => { cleanup(); vi.resetAllMocks(); });
beforeEach(() => { vi.mocked(listSimulationJobs).mockResolvedValue({ items: [] }); });
const saved = { resultId: 'r', jobId: 'job', status: 'completed' as const, createdAt: '2026-10-18' };
const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
};

it('opens a stored result without requesting Lab sync, even while jobs are unavailable', async () => {
  vi.mocked(listSimulationJobs).mockRejectedValue(new Error('Lab status unavailable'));
  vi.mocked(listSimulationResults).mockImplementation(async (_id, options) => {
    if (options?.sync) throw new Error('Lab should not be called');
    return { items: [saved] };
  });
  const hook = renderHook(() => useSimulationJobResults({ simulationId: 's' }));
  await waitFor(() => expect(hook.result.current.results).toEqual([saved]));
  expect(hook.result.current.resultsError).toBeNull();
  expect(listSimulationResults).toHaveBeenCalledExactlyOnceWith('s', { sync: false });
});

it('discovers outputs after an empty stored list instead of claiming there are no outputs', async () => {
  vi.mocked(listSimulationResults).mockResolvedValueOnce({ items: [] }).mockResolvedValueOnce({ items: [saved] });
  const hook = renderHook(() => useSimulationJobResults({ simulationId: 's' }));
  await waitFor(() => expect(hook.result.current.results).toEqual([saved]));
  expect(vi.mocked(listSimulationResults).mock.calls).toEqual([['s', { sync: false }], ['s', { sync: true }]]);
});

it('reports discovery failure without publishing an empty successful snapshot', async () => {
  vi.mocked(listSimulationResults).mockResolvedValueOnce({ items: [] }).mockRejectedValueOnce(new Error('offline'));
  const hook = renderHook(() => useSimulationJobResults({ simulationId: 's' }));
  await waitFor(() => expect(hook.result.current.resultsError).toBeTruthy());
  expect(hook.result.current.resultsSnapshot).toBeNull();
});

it('does not synchronize an abandoned selection after its late empty read', async () => {
  const first = deferred<{ items: typeof saved[] }>();
  vi.mocked(listSimulationResults).mockImplementation(id => id === 'a' ? first.promise : Promise.resolve({ items: [saved] }));
  const hook = renderHook(({ id }) => useSimulationJobResults({ simulationId: id }), { initialProps: { id: 'a' } });
  hook.rerender({ id: 'b' });
  await waitFor(() => expect(hook.result.current.resultsSnapshot?.simulationId).toBe('b'));
  await act(async () => first.resolve({ items: [] }));
  expect(listSimulationResults).not.toHaveBeenCalledWith('a', { sync: true });
  expect(hook.result.current.resultsSnapshot?.simulationId).toBe('b');
});

it('performs a fresh post-mutation synchronization after a pending stored read', async () => {
  const first = deferred<{ items: typeof saved[] }>();
  const newer = { ...saved, resultId: 'new', jobId: 'new-job' };
  vi.mocked(listSimulationResults).mockReturnValueOnce(first.promise).mockResolvedValueOnce({ items: [saved, newer] });
  const hook = renderHook(() => useSimulationJobResults({ simulationId: 's' }));
  let mutation!: ReturnType<typeof hook.result.current.refreshResultsAfterMutation>;
  act(() => { mutation = hook.result.current.refreshResultsAfterMutation('new-result'); });
  expect(listSimulationResults).toHaveBeenCalledTimes(1);
  await act(async () => { first.resolve({ items: [saved] }); await mutation; });
  expect(listSimulationResults).toHaveBeenLastCalledWith('s', { sync: true });
  expect(hook.result.current.results).toEqual([saved, newer]);
});

it('keeps a saved snapshot when explicit Job synchronization fails', async () => {
  vi.mocked(listSimulationResults).mockResolvedValueOnce({ items: [saved] })
    .mockResolvedValueOnce({ items: [saved] }).mockRejectedValueOnce(new Error('offline'));
  const hook = renderHook(() => useSimulationJobResults({ simulationId: 's' }));
  await waitFor(() => expect(hook.result.current.results).toEqual([saved]));
  await act(async () => { const outcome = await hook.result.current.syncResultForJob('new-job'); expect(outcome.result).toBeNull(); });
  expect(listSimulationResults).toHaveBeenLastCalledWith('s', { sync: true });
  expect(hook.result.current.results).toEqual([saved]);
  expect(hook.result.current.resultsError).toBeTruthy();
});

it('selects a known Job from storage without requesting a fresh Lab sync', async () => {
  vi.mocked(listSimulationResults).mockImplementation(async (_id, options) => {
    if (options?.sync) throw new Error('Lab unavailable');
    return { items: [saved] };
  });
  const hook = renderHook(() => useSimulationJobResults({ simulationId: 's' }));
  await waitFor(() => expect(hook.result.current.results).toEqual([saved]));
  await act(async () => {
    const selected = await hook.result.current.syncResultForJob('job');
    expect(selected.result).toEqual(saved);
  });
  expect(vi.mocked(listSimulationResults).mock.calls.every(([, options]) => options?.sync === false)).toBe(true);
});

it('discovers a newly selected Job even when another Job already has a stored result', async () => {
  const newer = { ...saved, resultId: 'new', jobId: 'new-job' };
  vi.mocked(listSimulationResults).mockImplementation(async (_id, options) => ({
    items: options?.sync ? [saved, newer] : [saved],
  }));
  const hook = renderHook(() => useSimulationJobResults({ simulationId: 's' }));
  await waitFor(() => expect(hook.result.current.results).toEqual([saved]));
  await act(async () => {
    expect((await hook.result.current.syncResultForJob('new-job')).result).toEqual(newer);
  });
  expect(listSimulationResults).toHaveBeenLastCalledWith('s', { sync: true });
  expect(hook.result.current.results).toEqual([saved, newer]);
});

it('does not repeat discovery when a selected Job still has no outputs', async () => {
  vi.mocked(listSimulationResults).mockResolvedValue({ items: [] });
  const hook = renderHook(() => useSimulationJobResults({ simulationId: 's', loadResultsOnSimulationChange: false }));
  await act(async () => {
    expect((await hook.result.current.syncResultForJob('job')).result).toBeNull();
  });
  expect(vi.mocked(listSimulationResults).mock.calls).toEqual([['s', { sync: false }], ['s', { sync: true }]]);
});

it('opens the first stored snapshot while a newer Lab refresh is pending, then accepts its empty result', async () => {
  const stored = deferred<{ items: typeof saved[] }>();
  const fresh = deferred<{ items: typeof saved[] }>();
  vi.mocked(listSimulationResults).mockReturnValueOnce(stored.promise).mockReturnValueOnce(fresh.promise);
  const hook = renderHook(() => useSimulationJobResults({ simulationId: 's' }));
  let refresh!: ReturnType<typeof hook.result.current.refreshResultsAfterMutation>;
  act(() => { refresh = hook.result.current.refreshResultsAfterMutation('output-event'); });
  await act(async () => stored.resolve({ items: [saved] }));
  expect(hook.result.current.results).toEqual([saved]);
  expect(hook.result.current.resultsLoading).toBe(true);
  await act(async () => { fresh.resolve({ items: [] }); await refresh; });
  expect(hook.result.current.results).toEqual([]);
  expect(hook.result.current.resultsLoading).toBe(false);
});
