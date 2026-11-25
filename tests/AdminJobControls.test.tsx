import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AdminSimulationsPanel } from '@/components/pages/admin/adminSimulationsPanel';
import { AdminSimulationJobsPanel } from '@/components/pages/admin/adminSimulationJobsPanel';
import { useAdminCheckpointRefresh, useCancelAdminJobMutation } from '@/components/pages/admin/adminJobMutations';
import { apiRequest } from '@/lib/apiClient';
import { buildAdminQueryKeys, type AdminSimulationSummary, type JobDetail } from '@/lib/api/admin';
import type { JobCheckpointState } from '@/lib/api/jobCheckpoints';
import { getResultCheckpointGeneration } from '@/components/simulation/viewer/vtkCheckpointGeneration';

vi.mock('@/lib/apiClient', async original => ({ ...await original<typeof import('@/lib/apiClient')>(), apiRequest: vi.fn() }));
vi.mock('@/components/providers/LanguageProvider', () => ({ useOptionalLanguage: () => ({ t: (key: string) => key }) }));
vi.mock('@/components/simulation/workbench/JobInputPreview', () => ({ JobInputPreview: () => null }));
const idle = { error: null, isError: false, isLoading: false, isFetching: false };
const job = { jobId: 'job', simulationId: 'simulation', status: 'running', labJobId: 'lab', mpiNodes: ['i019:2'],
  parameterSnapshot: null, finalParameterSnapshot: null } as JobDetail;
const checkpoint = (status: JobCheckpointState['status']): JobCheckpointState => ({
  jobId: 'job', status, checkpoint: null, latest: null,
  canPause: status === 'running', canResume: status === 'paused', reason: null,
});
const panelProps = { canCancelSelectedJob: true, cancelJob: idle, isSyncPending: false,
  jobEvents: { ...idle, data: { items: [] } }, jobs: { ...idle, data: { items: [] } },
  liveUpdates: { connectionError: null, connectionState: 'idle' as const },
  selectedJob: { ...idle, data: job }, selectedJobId: 'job', selectedJobIsActive: true,
  selectedJobStatus: 'running', syncJob: idle,
  onRefresh: vi.fn(), onCancelJob: vi.fn(), onSelectJob: vi.fn(), onSyncJob: vi.fn(),
};
beforeEach(() => vi.resetAllMocks());
afterEach(cleanup);

it('places MPI between Created and Details and shows the same saved nodes on mobile', () => {
  const simulation: AdminSimulationSummary = { simulationId: 'simulation', title: 'Experiment', owner: { userId: 'owner', name: 'Owner' },
    status: 'completed', runningNodes: [], mpiNodes: ['i019', 'i023'], createdAt: '2026-11-25T00:00:00Z', lastExecutedAt: null };
  render(<AdminSimulationsPanel ownerUserId="" requestPage={1} requestSize={20} simulationStatus="all"
    simulations={{ ...idle, data: { items: [simulation] } }} onOwnerUserIdChange={vi.fn()} onPageChange={vi.fn()}
    onSelectSimulation={vi.fn()} onSizeChange={vi.fn()} onStatusChange={vi.fn()} />);
  expect(screen.getAllByRole('columnheader').map(cell => cell.textContent)).toEqual(['Title', 'Owner', 'Status', 'Created', 'MPI', 'Details']);
  expect(screen.getByText('i019, i023')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Show details for Experiment' }));
  expect(screen.getAllByText('i019, i023')).toHaveLength(2);
});

it('reads capability before pausing and disables competing stop/sync actions while it waits', async () => {
  let resolve!: (value: unknown) => void;
  vi.mocked(apiRequest).mockImplementationOnce(() => new Promise(done => { resolve = done; })).mockResolvedValueOnce(checkpoint('paused'));
  const changed = vi.fn();
  render(<AdminSimulationJobsPanel {...panelProps} onCheckpointChanged={changed} />);
  fireEvent.click(screen.getByRole('button', { name: 'simulation2.checkpoint.pause' }));
  expect(screen.getByRole('button', { name: 'Stop Job', hidden: true })).toHaveProperty('disabled', true);
  expect(screen.getByRole('button', { name: 'Sync Lab', hidden: true })).toHaveProperty('disabled', true);
  await act(async () => resolve(checkpoint('running')));
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'simulation2.checkpoint.pause' }));
  await waitFor(() => expect(changed).toHaveBeenLastCalledWith(checkpoint('paused')));
  expect(vi.mocked(apiRequest).mock.calls.map(([url]) => url)).toEqual(['/api/v1/jobs/job/checkpoints', '/api/v1/jobs/job/pause-requests']);
});

it('resumes paused jobs and gives a reason why Stop is disabled', async () => {
  vi.mocked(apiRequest).mockResolvedValueOnce(checkpoint('paused')).mockResolvedValueOnce(checkpoint('running'));
  render(<AdminSimulationJobsPanel {...panelProps} canCancelSelectedJob={false}
    selectedJobStatus="paused" selectedJob={{ ...idle, data: { ...job, status: 'paused' } }} />);
  expect(screen.getByRole('button', { name: 'Stop Job' })).toHaveProperty('disabled', true);
  expect(screen.getByText(/To stop this Job, resume/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'simulation2.checkpoint.resume' }));
  const confirm = within(screen.getByRole('dialog')).getByRole('button', { name: 'simulation2.checkpoint.resume' });
  await waitFor(() => expect(confirm).toHaveProperty('disabled', false));
  fireEvent.click(confirm);
  await waitFor(() => expect(apiRequest).toHaveBeenCalledWith('/api/v1/jobs/job/resume-requests', expect.objectContaining({ method: 'POST' })));
});

it('does not expose checkpoint controls for a stale selection, missing Lab ID, or terminal job', () => {
  const view = render(<AdminSimulationJobsPanel {...panelProps} selectedJobId="different" />);
  expect(screen.queryByRole('button', { name: 'simulation2.checkpoint.pause' })).toBeNull();
  view.rerender(<AdminSimulationJobsPanel {...panelProps} selectedJob={{ ...idle, data: { ...job, labJobId: null } }} />);
  expect(screen.queryByRole('button', { name: 'simulation2.checkpoint.pause' })).toBeNull();
  view.rerender(<AdminSimulationJobsPanel {...panelProps} selectedJob={{ ...idle, data: { ...job, status: 'completed' } }} />);
  expect(screen.queryByRole('button', { name: 'simulation2.checkpoint.pause' })).toBeNull();
});

it('refreshes admin job/list/event caches and changes the resumed result generation', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const key = buildAdminQueryKeys.jobDetail('job', { sync: false });
  client.setQueryData(key, job);
  const invalidate = vi.spyOn(client, 'invalidateQueries');
  const { result } = renderHook(() => useAdminCheckpointRefresh('simulation', 'job', [{ resultId: 'admin-result', jobId: 'job' } as never]), {
    wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
  await act(async () => result.current.onChanged(checkpoint('paused')));
  await waitFor(() => expect(client.getQueryData<JobDetail>(key)?.status).toBe('paused'));
  expect(result.current.viewerRevision).toBe('');
  await act(async () => result.current.onChanged({ ...checkpoint('running'), checkpoint: { operationId: 'epoch', snapshot: null, step: 10, time: null, outputHistory: 'restart/history/epoch' } }));
  await waitFor(() => expect(client.getQueryData<JobDetail>(key)?.status).toBe('running'));
  expect(getResultCheckpointGeneration('admin-result')).toBe('epoch');
  expect(result.current.viewerRevision).toBe('job:epoch');
  expect(invalidate).toHaveBeenCalledWith({ queryKey: buildAdminQueryKeys.job('job') });
  expect(invalidate).toHaveBeenCalledWith({ queryKey: buildAdminQueryKeys.jobs('simulation') });
  await act(async () => result.current.onChanged({ ...checkpoint('paused'), jobId: 'unrelated' }));
  expect(client.getQueryData<JobDetail>(key)?.status).toBe('running');
});

it('rechecks simulation ownership before stopping and preserves pending versus confirmed stop', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const closed = vi.fn();
  const { result } = renderHook(() => useCancelAdminJobMutation({ selectedSimulationId: 'simulation', onCancelled: closed }), {
    wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
  vi.mocked(apiRequest).mockResolvedValueOnce({ ...job, simulationId: 'other' });
  await act(async () => { await expect(result.current.mutateAsync('job')).rejects.toThrow('does not belong'); });
  expect(apiRequest).toHaveBeenCalledTimes(1);
  expect(closed).not.toHaveBeenCalled();
  vi.mocked(apiRequest).mockResolvedValueOnce(job).mockResolvedValueOnce({ jobId: 'job', status: 'stop_pending', cancelledAt: null });
  await act(async () => { await result.current.mutateAsync('job'); });
  expect(apiRequest).toHaveBeenLastCalledWith('/api/v1/jobs/job/cancel', expect.objectContaining({ method: 'POST' }));
  expect(closed).toHaveBeenCalledOnce();
  expect(client.getQueryData<JobDetail>(buildAdminQueryKeys.jobDetail('job', { sync: false }))?.status).toBe('running');
});
