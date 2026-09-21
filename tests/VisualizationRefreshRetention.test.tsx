import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useSimulationJobResults, type SimulationResultListSnapshot } from '@/components/simulation/sessions/useSimulationJobResults';
import { useResultTabResultSync } from '@/components/pages/simulation/simulation2/useResultTabResultSync';
import { listSimulationJobs, type JobSummary } from '@/lib/api/jobs';
import { listSimulationResults } from '@/lib/api/results';

vi.mock('@/lib/api/jobs', () => ({ listSimulationJobs: vi.fn() }));
vi.mock('@/lib/api/results', () => ({ listSimulationResults: vi.fn() }));
vi.mock('@/lib/api/resourceEvents', () => ({ subscribeSimulationEvents: () => ({ cleanup: vi.fn() }) }));
afterEach(() => { cleanup(); vi.resetAllMocks(); });

const resultItem = { resultId: 'r', jobId: 'job', status: 'failed' as const, createdAt: '2026-09-21' };
const snapshot: SimulationResultListSnapshot = { simulationId: 's', selectionGeneration: 0, requestSeq: 1, items: [resultItem] };

it('uses a known failed Result while a tab-entry refresh is pending and after it fails', async () => {
  let finish!: (value: null) => void;
  const refresh = vi.fn(() => new Promise<null>(resolve => { finish = resolve; }));
  const hook = renderHook(() => useResultTabResultSync({ enabled: true, chatSessionId: 'chat', simulationId: 's', resultsSnapshot: snapshot, refreshResults: refresh }));
  expect(hook.result.current).toBe(true);
  await act(async () => finish(null));
  expect(hook.result.current).toBe(true);
  expect(refresh).toHaveBeenCalledTimes(1);
});

it('does not use another Simulation snapshot as a known Result', () => {
  const refresh = vi.fn(async () => null);
  const hook = renderHook(() => useResultTabResultSync({ enabled: true, chatSessionId: 'chat', simulationId: 'other', resultsSnapshot: snapshot, refreshResults: refresh }));
  expect(hook.result.current).toBe(false);
});

it('preserves jobs and results after both ordinary and mutation refresh failures', async () => {
  const job: JobSummary = { jobId: 'job', status: 'failed', title: 'Job', description: null, mpiNodes: [], mpiProcesses: null, submittedAt: '', startedAt: null, finishedAt: null };
  vi.mocked(listSimulationJobs).mockResolvedValue({ items: [job] });
  vi.mocked(listSimulationResults).mockResolvedValue({ items: [resultItem] });
  const hook = renderHook(({ simulationId }) => useSimulationJobResults({ simulationId }), { initialProps: { simulationId: 's' } });
  await waitFor(() => expect(hook.result.current.results).toEqual([resultItem]));
  const jobsBefore = hook.result.current.jobsSnapshot;
  const resultsBefore = hook.result.current.resultsSnapshot;
  vi.mocked(listSimulationJobs).mockRejectedValue(new Error('jobs unavailable'));
  vi.mocked(listSimulationResults).mockRejectedValue(new Error('results unavailable'));
  await act(async () => hook.result.current.refresh());
  await act(async () => hook.result.current.refreshAfterMutation('test'));
  expect(hook.result.current.jobsSnapshot).toBe(jobsBefore);
  expect(hook.result.current.resultsSnapshot).toBe(resultsBefore);
  expect(hook.result.current.jobsError).toBeTruthy();
  expect(hook.result.current.resultsError).toBeTruthy();
  hook.rerender({ simulationId: 'other' });
  expect(hook.result.current.jobs).toBeNull();
  expect(hook.result.current.results).toBeNull();
  await waitFor(() => expect(hook.result.current.loading).toBe(false));
});
