import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { usePythonIdeExecution } from '@/components/pages/pfm-ide/usePythonIdeExecution';
import { pythonIdeApi, type PythonIdeFile, type PythonIdeJob } from '@/lib/api/pythonIde';
import { ApiError } from '@/lib/apiClient';

vi.mock('@/lib/api/pythonIde', () => ({ pythonIdeApi: {
  latestJob: vi.fn(), listFiles: vi.fn(), submitJob: vi.fn(), getJob: vi.fn(), stopJob: vi.fn(),
} }));
const file: PythonIdeFile = { fileId: 'file', workspaceId: 'one', path: 'main.py', content: 'print(1)', revision: 1, createdAt: '', updatedAt: '' };
const job = (state: PythonIdeJob['state'] = 'running', workspaceId = 'one'): PythonIdeJob => ({
  jobId: 'job', workspaceId, state, mode: 'run', entryPath: 'main.py', createdAt: '',
  startedAt: null, finishedAt: null, node: 'i001', exitCode: null, elapsedSeconds: null,
  output: 'before stop\n', outputTruncated: false, message: null,
});
const missing = () => Promise.reject(new ApiError(404, { error: { code: 'IDE_JOB_NOT_FOUND', message: 'missing' } }));
beforeEach(() => {
  vi.mocked(pythonIdeApi.latestJob).mockImplementation(missing);
  vi.mocked(pythonIdeApi.listFiles).mockResolvedValue({ items: [file] });
  vi.mocked(pythonIdeApi.submitJob).mockResolvedValue(job());
});
afterEach(() => { cleanup(); vi.resetAllMocks(); vi.useRealTimers(); });

async function settled() { await act(async () => { await Promise.resolve(); }); }

describe('Python IDE Lab execution', () => {
  it('saves before submitting the authoritative revision and blocks double clicks', async () => {
    const save = vi.fn(async () => {
      vi.mocked(pythonIdeApi.listFiles).mockResolvedValue({ items: [{ ...file, revision: 2 }] });
      return true;
    });
    const { result } = renderHook(() => usePythonIdeExecution('one', file, true, save));
    await settled();
    await act(async () => { await Promise.all([result.current.run('run'), result.current.run('run')]); });
    expect(save).toHaveBeenCalledOnce();
    expect(pythonIdeApi.submitJob).toHaveBeenCalledExactlyOnceWith('one', { ...file, revision: 2 }, 'run');
    expect(result.current.job?.node).toBe('i001');
  });

  it('does not execute after a failed save', async () => {
    const { result } = renderHook(() => usePythonIdeExecution('one', file, true, async () => false));
    await settled();
    await act(async () => { await result.current.run('compile'); });
    expect(pythonIdeApi.submitJob).not.toHaveBeenCalled();
  });

  it('restores running jobs, polls retained output, and waits for confirmed cancellation', async () => {
    vi.mocked(pythonIdeApi.latestJob).mockResolvedValue(job());
    vi.mocked(pythonIdeApi.stopJob).mockResolvedValue(job('stopping'));
    vi.mocked(pythonIdeApi.getJob).mockResolvedValue(job('cancelled'));
    const { result } = renderHook(() => usePythonIdeExecution('one', file, false, async () => true));
    await settled();
    expect(result.current.active).toBe(true);
    vi.useFakeTimers();
    await act(async () => { await result.current.stop(); });
    expect(result.current.job?.state).toBe('stopping');
    expect(result.current.active).toBe(true);
    await act(async () => { await vi.advanceTimersByTimeAsync(1500); });
    expect(result.current.job?.state).toBe('cancelled');
    expect(result.current.active).toBe(false);
    expect(result.current.job?.output).toContain('before stop');
  });

  it('recovers a timed out POST with GET without submitting twice', async () => {
    const { result } = renderHook(() => usePythonIdeExecution('one', file, false, async () => true));
    await settled();
    vi.mocked(pythonIdeApi.submitJob).mockRejectedValue(new Error('timeout'));
    vi.mocked(pythonIdeApi.latestJob).mockResolvedValue(job());
    await act(async () => { await result.current.run('run'); });
    expect(pythonIdeApi.submitJob).toHaveBeenCalledOnce();
    expect(result.current.job?.state).toBe('running');
    expect(result.current.error).toBe('timeout');
  });

  it('does not replace a new workspace with a late submission response', async () => {
    let resolve!: (value: PythonIdeJob) => void;
    vi.mocked(pythonIdeApi.submitJob).mockImplementation(() => new Promise(done => { resolve = done; }));
    const { result, rerender } = renderHook(({ workspace }) => usePythonIdeExecution(workspace, file, false, async () => true), { initialProps: { workspace: 'one' } });
    await settled();
    let pending!: Promise<void>;
    act(() => { pending = result.current.run('run'); });
    await waitFor(() => expect(pythonIdeApi.submitJob).toHaveBeenCalledOnce());
    rerender({ workspace: 'two' });
    await settled();
    await act(async () => { resolve(job()); await pending; });
    expect(result.current.job).toBeNull();
  });

  it('manual refresh reloads the latest retained execution', async () => {
    const { result } = renderHook(() => usePythonIdeExecution('one', file, false, async () => true));
    await settled();
    vi.mocked(pythonIdeApi.latestJob).mockResolvedValue(job('succeeded'));
    act(() => result.current.refresh());
    await settled();
    expect(result.current.job?.state).toBe('succeeded');
  });
});
