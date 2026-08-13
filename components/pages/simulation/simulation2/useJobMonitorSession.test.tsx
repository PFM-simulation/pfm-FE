import { act, renderHook } from '@testing-library/react';
import type { Dispatch, SetStateAction } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { JobDetail } from '@/lib/api/sharedTypes';
import type { WorkflowState } from './workflowTypes';
import { useJobMonitorSession } from './useJobMonitorSession';

const mocks = vi.hoisted(() => ({
  createJobMonitorWebSocketUrl: vi.fn(() => 'ws://example.test/job-monitor'),
  getJob: vi.fn(),
  listJobEvents: vi.fn(),
  refreshAccessToken: vi.fn(),
}));

vi.mock('@/lib/auth', () => ({
  getAccessToken: vi.fn(() => 'unit-test-access-token-not-a-credential'),
  refreshAccessToken: mocks.refreshAccessToken,
}));

vi.mock('@/lib/api/jobs', () => ({
  createJobMonitorWebSocketUrl: mocks.createJobMonitorWebSocketUrl,
  getJob: mocks.getJob,
  isTerminalJobStatus: (status: string | null | undefined) => (
    status === 'completed' || status === 'failed' || status === 'cancelled'
  ),
  listJobEvents: mocks.listJobEvents,
}));

class TestWebSocket {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSED = 3;
  static instances: TestWebSocket[] = [];

  readonly sent: string[] = [];
  readyState = TestWebSocket.CONNECTING;
  onopen: (() => void) | null = null;
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  onclose: ((event: CloseEvent) => void) | null = null;
  onerror: (() => void) | null = null;

  constructor(readonly url: string) {
    TestWebSocket.instances.push(this);
  }

  send(payload: string) {
    this.sent.push(payload);
  }

  close() {
    this.readyState = TestWebSocket.CLOSED;
  }

  open() {
    this.readyState = TestWebSocket.OPEN;
    this.onopen?.();
  }

  receive(payload: unknown) {
    this.onmessage?.({ data: JSON.stringify(payload) } as MessageEvent<string>);
  }

  serverClose(code: number) {
    this.readyState = TestWebSocket.CLOSED;
    this.onclose?.({ code } as CloseEvent);
  }
}

const statusLabels = {
  queued: 'Queued',
  running: 'Running',
  completed: 'Completed',
  failed: 'Failed',
  cancelled: 'Cancelled',
};

const jobPollRequestOptions = { timeoutMs: 10000 };

function createJob(status: JobDetail['status']): JobDetail {
  return {
    jobId: 'job-1',
    simulationId: 'simulation-1',
    status,
    title: 'Test job',
    description: null,
    mpiNodes: [],
    mpiProcesses: null,
    submittedAt: '2026-05-15T00:20:00.000Z',
    startedAt: status === 'submitted' || status === 'pending' ? null : '2026-05-15T00:20:01.000Z',
    finishedAt: status === 'completed' || status === 'failed' || status === 'cancelled'
      ? '2026-05-15T00:21:00.000Z'
      : null,
    resultId: status === 'completed' ? 'result-1' : null,
    labJobId: 'lab-job-1',
    progress: status === 'completed' ? 1 : 0.25,
    currentStep: status,
    errorMessage: status === 'failed' ? 'Job failed' : null,
    parameterSnapshot: null,
    finalParameterSnapshot: null,
    inputFile: null,
  };
}

function renderJobMonitor(
  jobId: WorkflowState['jobId'],
  jobStatus: WorkflowState['jobStatus'],
  setWorkflow: Dispatch<SetStateAction<WorkflowState>>,
  refreshSimulationStatus = vi.fn(async () => undefined),
) {
  return renderHook(() => useJobMonitorSession({
    jobId,
    jobStatus,
    statusLabels,
    setWorkflow,
    setIsLoading: vi.fn(),
    checkVisualizationAvailability: vi.fn(async () => 'result-1'),
    refreshSimulationStatus,
  }));
}

describe('useJobMonitorSession WebSocket with HTTP fallback contract', () => {
  const originalWebSocket = globalThis.WebSocket;

  beforeEach(() => {
    vi.useFakeTimers();
    TestWebSocket.instances = [];
    Object.defineProperty(globalThis, 'WebSocket', {
      configurable: true,
      value: TestWebSocket,
    });
    mocks.getJob.mockResolvedValue(createJob('running'));
    mocks.listJobEvents.mockResolvedValue({
      items: [{
        eventId: 'event-1',
        type: 'JOB_RUNNING',
        message: 'Job is running',
        createdAt: '2026-05-15T00:20:02.000Z',
      }],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
    Object.defineProperty(globalThis, 'WebSocket', {
      configurable: true,
      value: originalWebSocket,
    });
  });

  it('uses an immediate HTTP snapshot while the WebSocket connects', async () => {
    const setWorkflow = vi.fn();
    const refreshSimulationStatus = vi.fn(async () => undefined);
    const { result, unmount } = renderJobMonitor('job-1', 'running', setWorkflow, refreshSimulationStatus);

    act(() => {
      result.current.startJobMonitoring('job-1', 'simulation-1');
    });

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(mocks.listJobEvents).toHaveBeenCalledWith(
      'job-1',
      { sync: true },
      jobPollRequestOptions,
    );
    expect(mocks.getJob).toHaveBeenCalledWith(
      'job-1',
      { sync: false },
      jobPollRequestOptions,
    );
    expect(refreshSimulationStatus).toHaveBeenCalledWith('simulation-1');
    expect(mocks.createJobMonitorWebSocketUrl).toHaveBeenCalledWith('job-1', {
      accessToken: 'unit-test-access-token-not-a-credential',
      sync: false,
    });

    unmount();
  });

  it('subscribes first, answers application ping, and ignores another job identity', async () => {
    let workflow = {
      jobId: 'job-1',
      jobStatus: 'running',
      stage: 'running',
      cancelRequested: false,
      progress: 0.25,
      resultId: null,
      currentStep: 'Running',
      error: null,
      errorDetails: null,
    } as WorkflowState;
    const setWorkflow: Dispatch<SetStateAction<WorkflowState>> = vi.fn(updater => {
      workflow = typeof updater === 'function' ? updater(workflow) : updater;
    });
    const { result, unmount } = renderJobMonitor('job-1', 'running', setWorkflow);

    act(() => {
      result.current.startJobMonitoring('job-1', 'simulation-1');
      TestWebSocket.instances[0].open();
    });

    expect(TestWebSocket.instances[0].sent.map(payload => JSON.parse(payload))).toEqual([{
      type: 'subscribe',
      channels: ['status', 'scalars'],
      image_fields: [],
    }]);

    act(() => {
      TestWebSocket.instances[0].receive({ type: 'ping' });
    });
    expect(JSON.parse(TestWebSocket.instances[0].sent[1])).toEqual({ type: 'pong' });

    act(() => {
      TestWebSocket.instances[0].receive({
        type: 'status',
        jobId: 'job-other',
        simulationId: 'simulation-1',
        state: 'failed',
        message: 'Wrong job',
      });
    });
    expect(workflow.jobStatus).toBe('running');

    unmount();
  });

  it('preserves a terminal snapshot when a stale WebSocket status arrives', () => {
    let workflow = {
      jobId: 'job-1',
      jobStatus: 'completed',
      stage: 'completed',
      cancelRequested: false,
      progress: 1,
      resultId: 'result-1',
      currentStep: 'Completed',
      error: null,
      errorDetails: null,
    } as WorkflowState;
    const setWorkflow: Dispatch<SetStateAction<WorkflowState>> = vi.fn(updater => {
      workflow = typeof updater === 'function' ? updater(workflow) : updater;
    });
    const { result, unmount } = renderJobMonitor('job-1', 'completed', setWorkflow);

    act(() => {
      result.current.startJobMonitoring('job-1', 'simulation-1');
      TestWebSocket.instances[0].open();
      TestWebSocket.instances[0].receive({
        type: 'status',
        jobId: 'job-1',
        simulationId: 'simulation-1',
        state: 'running',
        message: 'Stale running update',
      });
    });

    expect(workflow).toMatchObject({
      jobStatus: 'completed',
      stage: 'completed',
      progress: 1,
      resultId: 'result-1',
      currentStep: 'Completed',
    });
    unmount();
  });

  it('refreshes the access token and reconnects after close code 1008', async () => {
    mocks.refreshAccessToken.mockResolvedValue({
      accessToken: 'refreshed-token',
      refreshToken: 'rotated-refresh-token',
      tokenType: 'Bearer',
      expiresIn: 3600,
    });
    const setWorkflow = vi.fn();
    const { result, unmount } = renderJobMonitor('job-1', 'running', setWorkflow);

    act(() => {
      result.current.startJobMonitoring('job-1', 'simulation-1');
      TestWebSocket.instances[0].open();
      TestWebSocket.instances[0].serverClose(1008);
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
      await Promise.resolve();
    });

    expect(mocks.refreshAccessToken).toHaveBeenCalledTimes(1);
    expect(TestWebSocket.instances).toHaveLength(2);
    unmount();
  });

  it('keeps the cancellation request transient until the backend reports a terminal status', async () => {
    let workflow = {
      jobId: 'job-1',
      jobStatus: 'running',
      stage: 'running',
      cancelRequested: true,
      progress: 25,
      currentStep: 'Cancellation is still pending',
      error: null,
      errorDetails: null,
    } as WorkflowState;
    const setWorkflow: Dispatch<SetStateAction<WorkflowState>> = vi.fn((updater) => {
      workflow = typeof updater === 'function' ? updater(workflow) : updater;
    });
    mocks.getJob.mockResolvedValueOnce(createJob('running'));

    const { result, unmount } = renderJobMonitor('job-1', 'running', setWorkflow);
    act(() => {
      result.current.startJobMonitoring('job-1', 'simulation-1');
    });

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(workflow.cancelRequested).toBe(true);

    mocks.getJob.mockResolvedValue(createJob('cancelled'));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(workflow.jobStatus).toBe('cancelled');
    expect(workflow.cancelRequested).toBe(false);
    unmount();
  });

  it('does not carry a failed terminal status into a newly submitted job', async () => {
    let workflow = {
      jobId: 'job-1',
      jobStatus: 'failed',
      stage: 'failed',
      cancelRequested: false,
      progress: 1,
      resultId: 'result-1',
      currentStep: 'Previous job failed',
      error: 'Previous job failed',
      errorDetails: null,
    } as WorkflowState;
    const setWorkflow: Dispatch<SetStateAction<WorkflowState>> = vi.fn((updater) => {
      workflow = typeof updater === 'function' ? updater(workflow) : updater;
    });
    mocks.getJob.mockResolvedValue({
      ...createJob('pending'),
      jobId: 'job-2',
      currentStep: 'Pending',
      errorMessage: null,
      progress: null,
      resultId: null,
    });

    const { result, unmount } = renderJobMonitor('job-1', 'failed', setWorkflow);
    act(() => {
      result.current.startJobMonitoring('job-2', 'simulation-2');
    });

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(workflow.jobId).toBe('job-2');
    expect(workflow.jobStatus).toBe('pending');
    expect(workflow.stage).toBe('queued');
    expect(workflow.progress).toBe(0);
    expect(workflow.resultId).toBeNull();
    expect(workflow.error).toBeNull();
    unmount();
  });

  it('keeps polling single-flight while a status request is pending', async () => {
    const pendingJob = new Promise<JobDetail>(() => undefined);
    mocks.getJob.mockReturnValue(pendingJob);
    const setWorkflow = vi.fn();
    const { result, unmount } = renderJobMonitor('job-1', 'running', setWorkflow);

    act(() => {
      result.current.startJobMonitoring('job-1', 'simulation-1');
    });

    await act(async () => {
      await Promise.resolve();
      await vi.advanceTimersByTimeAsync(6000);
    });

    expect(mocks.getJob).toHaveBeenCalledTimes(1);
    unmount();
  });
});
