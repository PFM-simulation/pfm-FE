import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiRequest, ApiError } from '@/lib/apiClient';
import { parseJobCheckpointState, requestJobCheckpoint } from '@/lib/api/jobCheckpoints';
import { useJobCheckpointControl } from '@/components/simulation/results/useJobCheckpointControl';
import { JobCheckpointControls } from '@/components/simulation/results/JobCheckpointControls';
import { isActiveJobStatus, isTerminalJobStatus } from '@/lib/api/jobs';
import { mapJobStatusToWorkflowStage, getRunningJobNodeNames } from '@/components/pages/simulation/simulation2/workflowMappers';

vi.mock('@/lib/apiClient', async original => ({ ...await original<typeof import('@/lib/apiClient')>(), apiRequest: vi.fn() }));
vi.mock('@/components/providers/LanguageProvider', () => ({ useOptionalLanguage: () => ({ language: 'ko', t: (key: string) => key }) }));
function state(status = 'running', jobId = 'job') {
  return { jobId, status, checkpoint: { snapshot: 'restart/archive/pause_x', step: 100, time: '1', operationId: 'epoch', outputHistory: null },
    latest: null, canPause: status === 'running', canResume: status === 'paused', reason: null };
}
afterEach(() => cleanup());
beforeEach(() => vi.resetAllMocks());

describe('checkpoint contract and workflow', () => {
  it('validates identity, numeric step and pending state', async () => {
    expect(() => parseJobCheckpointState(state('paused', 'other'), 'job')).toThrow();
    expect(() => parseJobCheckpointState({ ...state(), checkpoint: { ...state().checkpoint, step: -1 } }, 'job')).toThrow();
    vi.mocked(apiRequest).mockResolvedValue(state('pausing'));
    const response = await requestJobCheckpoint('job', 'pause');
    expect(response.status).toBe('pausing');
    expect(apiRequest).toHaveBeenCalledWith('/api/v1/jobs/job/pause-requests', expect.objectContaining({ method: 'POST' }));
  });
  it('keeps paused resumable, and allocates no running nodes to paused jobs', () => {
    expect(isActiveJobStatus('paused')).toBe(true);
    expect(isTerminalJobStatus('paused')).toBe(false);
    expect(mapJobStatusToWorkflowStage('paused', 'running')).toBe('paused');
    expect(getRunningJobNodeNames([{ status: 'paused', mpiNodes: ['old:2'] }, { status: 'resuming', mpiNodes: ['new:2'] }])).toEqual(['new']);
  });
  it('refreshes actual state after an ambiguous mutation without submitting twice', async () => {
    vi.mocked(apiRequest).mockRejectedValueOnce(new Error('timeout')).mockResolvedValueOnce(state('resuming'));
    const changed = vi.fn();
    const { result } = renderHook(() => useJobCheckpointControl('job', changed));
    await act(async () => { await result.current.run('resume'); });
    expect(result.current.state?.status).toBe('resuming');
    expect(result.current.error).toBeTruthy();
    expect(vi.mocked(apiRequest).mock.calls.map(([url]) => url)).toEqual(['/api/v1/jobs/job/resume-requests', '/api/v1/jobs/job/checkpoints']);
  });
  it('does not apply an old job response after selection changes', async () => {
    let resolve!: (value: unknown) => void;
    vi.mocked(apiRequest).mockImplementationOnce(() => new Promise(yes => { resolve = yes; }));
    const changed = vi.fn();
    const { result, rerender } = renderHook(({ id }) => useJobCheckpointControl(id, changed), { initialProps: { id: 'old' } });
    let pending!: Promise<void>;
    act(() => { pending = result.current.run('pause'); });
    rerender({ id: 'new' });
    await act(async () => { resolve(state('paused', 'old')); await pending; });
    expect(changed).not.toHaveBeenCalled();
    expect(result.current.state).toBeNull();
  });
  it('shows checkpoint location before the shared desktop/mobile pause action', async () => {
    vi.mocked(apiRequest).mockResolvedValueOnce(state()).mockResolvedValueOnce(state('paused'));
    const changed = vi.fn();
    render(<JobCheckpointControls jobId="job" status="running" onChanged={changed} />);
    fireEvent.click(screen.getByRole('button', { name: 'simulation2.checkpoint.pause' }));
    await waitFor(() => expect(screen.getByText(/100/)).toBeTruthy());
    expect(screen.getByText('simulation2.checkpoint.help')).toBeTruthy();
    const buttons = screen.getAllByRole('button', { name: 'simulation2.checkpoint.pause' });
    fireEvent.click(buttons[buttons.length - 1]);
    await waitFor(() => expect(changed).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'paused' })));
    expect(screen.getByRole('button', { name: 'simulation2.checkpoint.resume' })).toBeTruthy();
  });
  it('does not submit a pause when the authoritative checkpoint lookup returns 404', async () => {
    vi.mocked(apiRequest).mockRejectedValueOnce(new ApiError(404, {
      error: { code: 'NOT_FOUND', message: 'Checkpoint route unavailable.' },
    }));
    render(<JobCheckpointControls jobId="job" status="running" />);
    fireEvent.click(screen.getByRole('button', { name: 'simulation2.checkpoint.pause' }));
    await waitFor(() => expect(screen.getByRole('button', {
      name: 'simulation2.checkpoint.refresh',
    })).toHaveProperty('disabled', false));
    const pauseButtons = screen.getAllByRole('button', { name: 'simulation2.checkpoint.pause' });
    expect(pauseButtons[pauseButtons.length - 1]).toHaveProperty('disabled', true);
    expect(vi.mocked(apiRequest).mock.calls.map(([url]) => url)).toEqual([
      '/api/v1/jobs/job/checkpoints',
    ]);
  });
});

it('reads recomputed frames after resume without reusing the same-name old cache entry', async () => {
  const { VtkRequestCache } = await import('@/components/simulation/viewer/VtkRequestCache');
  const { markResultCheckpointGeneration } = await import('@/components/simulation/viewer/vtkCheckpointGeneration');
  const { getPhysicalTimeCatalogStore } = await import('@/components/simulation/viewer/physicalTimeCatalogStore');
  const frame = { size_bytes: 1, piece_files: [], physical_time: 1, physical_time_unit: 's' };
  const source = { listTimesteps: vi.fn(), listTimestepLabels: vi.fn(), getContent: vi.fn().mockResolvedValue(frame) };
  const cache = new VtkRequestCache(1024, 512, source);
  const resultId = 'resumed-cache-result';
  const originalTimes = getPhysicalTimeCatalogStore(resultId, 'TEMP');
  await cache.getContent(resultId, 'TEMP', 10);
  await cache.getContent(resultId, 'TEMP', 10);
  expect(source.getContent).toHaveBeenCalledTimes(1);
  markResultCheckpointGeneration(resultId, 'new-checkpoint-operation');
  await cache.getContent(resultId, 'TEMP', 10);
  expect(source.getContent).toHaveBeenCalledTimes(2);
  expect(getPhysicalTimeCatalogStore(resultId, 'TEMP')).not.toBe(originalTimes);
  cache.clear();
});
