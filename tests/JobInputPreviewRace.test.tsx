import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiRequest } from '@/lib/apiClient';
import { notifyAuthSessionChanged } from '@/lib/authSessionEvents';
import { previewSimulationInput } from '@/lib/api/simulations';
import { useJobInputPreview } from '@/components/simulation/workbench/useJobInputPreview';
import { JobInputPreview } from '@/components/simulation/workbench/JobInputPreview';
import { ContextPanel, ContextPanelActive } from '@/components/simulation/workbench/ContextPanel';
import { observeJobInputReadiness, trackJobInputSubmission, type JobInputReadiness } from '@/components/simulation/workbench/jobInputPreviewRequest';

vi.mock('@/components/pages/simulation/simulation2/workflowHelpers', () => ({ saveBlobDownload: vi.fn() }));
vi.mock('@/lib/apiClient', async original => ({
  ...await original<typeof import('@/lib/apiClient')>(), apiRequest: vi.fn(),
}));

function job(jobId = 'job', labJobId: string | null = 'lab', status: JobInputReadiness['status'] = 'submitted'): JobInputReadiness {
  return { jobId, simulationId: 'simulation', labJobId, status };
}
function file(jobId = 'job', content = 'STORED FILE') {
  return { jobId, title: jobId, description: null, filename: 'AA_PFM_input.TXT', content,
    contentEncoding: 'utf-8', mediaType: 'text/plain', sizeBytes: content.length };
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
const inputCalls = () => vi.mocked(apiRequest).mock.calls.filter(([path]) => path.endsWith('/input'));
const detailCalls = () => vi.mocked(apiRequest).mock.calls.filter(([path]) => path.includes('?sync=false'));
const flush = () => act(async () => { await Promise.resolve(); });
const advance = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

beforeEach(() => {
  vi.useFakeTimers();
  vi.resetAllMocks();
  notifyAuthSessionChanged();
  localStorage.clear();
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false, addEventListener() {}, removeEventListener() {} })));
  vi.mocked(apiRequest).mockImplementation(async path => path.endsWith('/input') ? file() : job());
});
afterEach(() => { cleanup(); notifyAuthSessionChanged(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('stored input request race acceptance', () => {
  it('T01/T08: defers a newly visible Job until its own create response; coalesces selection, WS and 201', async () => {
    const creation = deferred<JobInputReadiness>();
    const submit = vi.fn(() => creation.promise);
    const pending = trackJobInputSubmission('simulation', ['old-job'], submit);
    observeJobInputReadiness([job('job', null), job('old-job')]);
    const { result } = renderHook(() => useJobInputPreview('job'));
    await flush();
    expect(result.current.status).toBe('waiting');
    expect(inputCalls()).toHaveLength(0);
    act(() => observeJobInputReadiness([job()]));
    expect(inputCalls()).toHaveLength(0); // Even an early non-null WS does not replace this create response.
    await act(async () => { creation.resolve(job()); await pending; });
    act(() => observeJobInputReadiness([job()]));
    await flush();
    expect(inputCalls()).toHaveLength(1);
    expect(result.current.file?.content).toBe('STORED FILE');
    expect(submit).toHaveBeenCalledTimes(1);
  });

  it('T01: another existing Job stays readable during a new submission', async () => {
    const creation = deferred<JobInputReadiness>();
    const pending = trackJobInputSubmission('simulation', ['old-job'], () => creation.promise);
    observeJobInputReadiness([job('new-job', null), job('old-job')]);
    vi.mocked(apiRequest).mockResolvedValue(file('old-job'));
    const { result } = renderHook(() => useJobInputPreview('old-job'));
    await flush();
    expect(result.current.status).toBe('ready');
    expect(inputCalls()).toHaveLength(1);
    await act(async () => { creation.resolve(job('new-job')); await pending; });
  });

  it('T01: overlapping submissions release only the confirmed Job', async () => {
    const first = deferred<JobInputReadiness>();
    const second = deferred<JobInputReadiness>();
    const firstSubmit = trackJobInputSubmission('simulation', [], () => first.promise);
    const secondSubmit = trackJobInputSubmission('simulation', [], () => second.promise);
    observeJobInputReadiness([job('first'), job('second')]);
    vi.mocked(apiRequest).mockImplementation(async path => file(path.split('/')[4]));
    const firstPreview = renderHook(() => useJobInputPreview('first'));
    const secondPreview = renderHook(() => useJobInputPreview('second'));
    expect(inputCalls()).toHaveLength(0);
    await act(async () => { first.resolve(job('first')); await firstSubmit; });
    expect(firstPreview.result.current.status).toBe('ready');
    expect(secondPreview.result.current.status).toBe('waiting');
    expect(inputCalls()).toHaveLength(1);
    await act(async () => { second.resolve(job('second')); await secondSubmit; });
    expect(secondPreview.result.current.status).toBe('ready');
    expect(inputCalls()).toHaveLength(2);
  });

  it('T02: recovers only the typed 409 through sync=false detail without another create', async () => {
    observeJobInputReadiness([job()]);
    vi.mocked(apiRequest).mockRejectedValueOnce(new ApiError(409, { error: { code: 'LAB_JOB_ID_REQUIRED', message: 'arbitrary text' } }));
    const { result } = renderHook(() => useJobInputPreview('job'));
    await flush();
    expect(result.current.status).toBe('waiting');
    expect(result.current.error).toBeNull();
    await advance(999);
    expect(detailCalls()).toHaveLength(0);
    await advance(1);
    expect(vi.mocked(apiRequest).mock.calls.map(([path]) => path)).toEqual([
      '/api/v1/jobs/job/input', '/api/v1/jobs/job?sync=false', '/api/v1/jobs/job/input',
    ]);
    expect(result.current.status).toBe('ready');
    expect(vi.mocked(apiRequest).mock.calls.every(([, options]) => !options?.method)).toBe(true);
  });

  it('T03: accepts a null-ID 201 then uses the existing WS without a duplicate detail request', async () => {
    await trackJobInputSubmission('simulation', [], async () => job('job', null));
    const { result } = renderHook(() => useJobInputPreview('job'));
    await advance(500);
    expect(result.current.status).toBe('waiting');
    act(() => observeJobInputReadiness([job()]));
    await flush();
    expect(detailCalls()).toHaveLength(0);
    expect(inputCalls()).toHaveLength(1);
    expect(result.current.status).toBe('ready');
  });

  it.each(['failed', 'cancelled', 'completed', 'submitted'] as const)('T04: re-entry resolves latest detail and reads %s Jobs with an ID', async status => {
    vi.mocked(apiRequest).mockImplementation(async path => path.endsWith('/input') ? file() : job('job', 'lab', status));
    const { result } = renderHook(() => useJobInputPreview('job'));
    await flush();
    expect(detailCalls()).toHaveLength(1);
    expect(inputCalls()).toHaveLength(1);
    expect(result.current.status).toBe('ready');
  });

  it('T05: uses exactly 1/2/4/8/8 second intervals; repeated events do not reset the budget', async () => {
    const times: number[] = [];
    const started = Date.now();
    observeJobInputReadiness([job('job', null)]);
    vi.mocked(apiRequest).mockImplementation(async () => { times.push(Date.now() - started); return job('job', null); });
    const { result } = renderHook(() => useJobInputPreview('job'));
    for (const delay of [1_000, 2_000, 4_000, 8_000, 8_000]) {
      act(() => observeJobInputReadiness([job('job', null)]));
      await advance(delay);
    }
    expect(times).toEqual([1_000, 3_000, 7_000, 15_000, 23_000]);
    expect(result.current.status).toBe('unavailable');
    expect(result.current.message).toBe('timedOut');
    await advance(60_000);
    expect(detailCalls()).toHaveLength(5);
    expect(inputCalls()).toHaveLength(0);
  });

  it('T05: caps a stalled request at the same 30-second deadline and ignores late completion', async () => {
    const response = deferred<JobInputReadiness>();
    observeJobInputReadiness([job('job', null)]);
    vi.mocked(apiRequest).mockReturnValue(response.promise);
    const { result } = renderHook(() => useJobInputPreview('job'));
    await advance(1_000);
    const options = detailCalls()[0][1];
    expect(options?.timeoutMs).toBe(29_000);
    await advance(29_000);
    expect(options?.signal?.aborted).toBe(true);
    expect(result.current.message).toBe('timedOut');
    await act(async () => { response.resolve(job()); });
    expect(inputCalls()).toHaveLength(0);
  });

  it('T05: repeated input 409s share the same retries and cannot restart the wait', async () => {
    observeJobInputReadiness([job()]);
    vi.mocked(apiRequest).mockImplementation(async path => {
      if (path.endsWith('/input')) throw new ApiError(409, { error: { code: 'LAB_JOB_ID_REQUIRED', message: 'not ready' } });
      return job();
    });
    const { result } = renderHook(() => useJobInputPreview('job'));
    await flush();
    await advance(30_000);
    expect(detailCalls()).toHaveLength(5);
    expect(inputCalls()).toHaveLength(6);
    expect(result.current.message).toBe('timedOut');
  });

  it('T05: input started after readiness inherits the remaining deadline', async () => {
    observeJobInputReadiness([job('job', null)]);
    const input = deferred<ReturnType<typeof file>>();
    vi.mocked(apiRequest).mockImplementation(path => path.endsWith('/input') ? input.promise : Promise.resolve(job('job', null)));
    const { result } = renderHook(() => useJobInputPreview('job'));
    await advance(20_000);
    act(() => observeJobInputReadiness([job()]));
    const options = inputCalls()[0][1];
    expect(options?.timeoutMs).toBe(10_000);
    await advance(10_000);
    expect(options?.signal?.aborted).toBe(true);
    expect(result.current.message).toBe('timedOut');
    await act(async () => input.resolve(file()));
    expect(result.current.file).toBeNull();
  });

  it.each(['failed', 'cancelled', 'completed'] as const)('T06: terminates %s without an ID', async status => {
    observeJobInputReadiness([job('job', null, status)]);
    const { result } = renderHook(() => useJobInputPreview('job'));
    expect(result.current.message).toBe('terminal');
    await advance(30_000);
    expect(apiRequest).not.toHaveBeenCalled();
  });

  it.each([
    [409, 'HISTORICAL_INPUT_CONFLICT', 'conflict', true],
    [409, 'OTHER_CONFLICT', 'conflict', true],
    [404, 'HISTORICAL_INPUT_NOT_FOUND', 'fileMissing', true],
    [404, 'NOT_FOUND', 'notFound', false],
    [401, 'UNAUTHORIZED', 'authentication', false],
    [403, 'FORBIDDEN', 'forbidden', false],
    [502, 'UPSTREAM', 'transport', true],
    [503, 'UNAVAILABLE', 'transport', true],
  ] as const)('T06: distinguishes %s/%s from identifier readiness', async (status, code, message, canRetry) => {
    observeJobInputReadiness([job()]);
    vi.mocked(apiRequest).mockRejectedValue(new ApiError(status, { error: { code, message: 'same translated text' } }));
    const { result } = renderHook(() => useJobInputPreview('job'));
    await flush();
    expect(result.current).toMatchObject({ status: 'error', message, canRetry });
    await advance(30_000);
    expect(inputCalls()).toHaveLength(1);
    expect(detailCalls()).toHaveLength(0);
  });

  it('T06: network errors are manual recovery, cancellation is silent', async () => {
    observeJobInputReadiness([job()]);
    vi.mocked(apiRequest).mockRejectedValueOnce(new TypeError('fetch failed'));
    const { result } = renderHook(() => useJobInputPreview('job'));
    await flush();
    expect(result.current.message).toBe('transport');
    vi.mocked(apiRequest).mockRejectedValueOnce(new DOMException('cancelled', 'AbortError'));
    act(() => result.current.retry());
    await flush();
    expect(result.current.status).toBe('idle');
    expect(result.current.error).toBeNull();
  });

  it('T07/T09: a ready WS cancels stale detail, whose late error cannot overwrite success', async () => {
    const staleDetail = deferred<JobInputReadiness>();
    vi.mocked(apiRequest).mockImplementation(path => path.endsWith('/input') ? Promise.resolve(file()) : staleDetail.promise);
    const { result } = renderHook(() => useJobInputPreview('job'));
    const signal = detailCalls()[0][1]?.signal;
    act(() => observeJobInputReadiness([job()]));
    await flush();
    expect(result.current.status).toBe('ready');
    expect(signal?.aborted).toBe(true);
    await act(async () => staleDetail.reject(new ApiError(409, { error: { code: 'LAB_JOB_ID_REQUIRED', message: 'stale' } })));
    expect(result.current.status).toBe('ready');
  });

  it('T07: selection, close and account switch cancel waits without touching shared sockets', async () => {
    observeJobInputReadiness([job('job', null), job('other', null)]);
    const { result, rerender } = renderHook(({ id, enabled }) => useJobInputPreview(id, enabled),
      { initialProps: { id: 'job', enabled: true } });
    rerender({ id: 'other', enabled: true });
    rerender({ id: 'other', enabled: false });
    await advance(30_000);
    expect(apiRequest).not.toHaveBeenCalled();
    rerender({ id: 'job', enabled: true });
    act(() => notifyAuthSessionChanged());
    expect(result.current.file).toBeNull();
    expect(result.current.status).toBe('idle');
    await advance(30_000);
    expect(apiRequest).not.toHaveBeenCalled();
  });

  it('T08: two visible consumers share one request and closing one retains the other', async () => {
    observeJobInputReadiness([job()]);
    const pending = deferred<ReturnType<typeof file>>();
    vi.mocked(apiRequest).mockReturnValue(pending.promise);
    const first = renderHook(() => useJobInputPreview('job'));
    const second = renderHook(() => useJobInputPreview('job'));
    expect(inputCalls()).toHaveLength(1);
    first.unmount();
    expect(inputCalls()[0][1]?.signal?.aborted).toBe(false);
    await act(async () => pending.resolve(file()));
    expect(second.result.current.status).toBe('ready');
  });

  it('T09: a cancelled recovery input cannot overwrite the reopened same Job with its late 409', async () => {
    observeJobInputReadiness([job()]);
    const staleInput = deferred<ReturnType<typeof file>>();
    let attempts = 0;
    vi.mocked(apiRequest).mockImplementation(async path => {
      if (!path.endsWith('/input')) return job();
      attempts += 1;
      if (attempts === 1) throw new ApiError(409, { error: { code: 'LAB_JOB_ID_REQUIRED', message: 'waiting' } });
      if (attempts === 2) return staleInput.promise;
      return file();
    });
    const { result, rerender } = renderHook(({ enabled }) => useJobInputPreview('job', enabled), { initialProps: { enabled: true } });
    await flush();
    await advance(1_000);
    rerender({ enabled: false });
    rerender({ enabled: true });
    await flush();
    expect(result.current.status).toBe('ready');
    await act(async () => staleInput.reject(new ApiError(409, { error: { code: 'LAB_JOB_ID_REQUIRED', message: 'late' } })));
    expect(result.current.status).toBe('ready');
    expect(result.current.error).toBeNull();
    expect(inputCalls()).toHaveLength(3);
  });

  it('T10: current-parameter preview stays separate from the stored content contract', async () => {
    observeJobInputReadiness([job()]);
    vi.mocked(apiRequest).mockImplementation(async path =>
      path === '/api/v1/simulation-input-previews' ? { preview: 'EDITED PARAMETERS' } : file());
    const { result } = renderHook(() => useJobInputPreview('job'));
    const preview = await previewSimulationInput({ simulationName: 'Test', alloyType: 'aluminum', inputTemplate: 'test',
      inputTemplateVersion: null, tdbFile: null, parameterDictionaryVersion: 'test', parameters: [], mpiNodes: [] });
    await flush();
    expect(preview.preview).toBe('EDITED PARAMETERS');
    expect(result.current.file?.content).toBe('STORED FILE');
  });

  it('an uncertain create releases the read gate without submitting again', async () => {
    const creation = deferred<JobInputReadiness>();
    const submit = vi.fn(() => creation.promise);
    const pending = trackJobInputSubmission('simulation', [], submit).catch(() => undefined);
    observeJobInputReadiness([job()]);
    const { result } = renderHook(() => useJobInputPreview('job'));
    expect(inputCalls()).toHaveLength(0);
    await act(async () => { creation.reject(new TypeError('timeout')); await pending; });
    expect(submit).toHaveBeenCalledTimes(1);
    expect(result.current.status).toBe('ready');
  });

  it.each([false, true])('desktop/mobile=%s: waiting, manual retry and disclosure/context close are accessible', async mobile => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: mobile, addEventListener() {}, removeEventListener() {} })));
    observeJobInputReadiness([job('job', null)]);
    vi.mocked(apiRequest).mockResolvedValue(job('job', null));
    const view = render(<ContextPanelActive.Provider value={true}><JobInputPreview jobId="job" /></ContextPanelActive.Provider>);
    expect(screen.getByRole('status').textContent).toContain('실행 입력 파일을 준비하고 있습니다.');
    expect(screen.queryByRole('alert')).toBeNull();
    await advance(30_000);
    expect(screen.getByRole('status').textContent).toContain('다시 확인해 주세요.');
    fireEvent.click(screen.getByRole('button', { name: '다시 확인' }));
    expect(screen.getByRole('status').textContent).toContain('준비하고 있습니다');
    fireEvent.click(screen.getByRole('button', { name: 'AA_PFM_Input Preview' }));
    const calls = vi.mocked(apiRequest).mock.calls.length;
    await advance(30_000);
    expect(vi.mocked(apiRequest).mock.calls).toHaveLength(calls);
    view.rerender(<ContextPanelActive.Provider value={false}><JobInputPreview jobId="job" /></ContextPanelActive.Provider>);
    expect(view.container.querySelector('pre')).toBeNull();
  });

  it('T07: the retained execution panel stops waiting when its tab or outer panel closes', async () => {
    observeJobInputReadiness([job('job', null)]);
    const surface = (activeTab: 'results' | 'chat', open = true) => (
      <ContextPanelActive.Provider value={open}>
        <ContextPanel activeTab={activeTab} visualizationPanel={<JobInputPreview jobId="job" />} nodeMonitoringPanel={null} />
      </ContextPanelActive.Provider>
    );
    const view = render(surface('results'));
    view.rerender(surface('chat'));
    await advance(30_000);
    expect(apiRequest).not.toHaveBeenCalled();
    view.rerender(surface('results'));
    expect(screen.getByRole('status').textContent).toContain('준비하고 있습니다');
    view.rerender(surface('results', false));
    await advance(30_000);
    expect(apiRequest).not.toHaveBeenCalled();
  });
});
