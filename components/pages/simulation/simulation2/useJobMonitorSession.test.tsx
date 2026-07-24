import { act, renderHook } from '@testing-library/react';
import type { Dispatch, SetStateAction } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { WorkflowState } from './workflowTypes';
import { useJobMonitorSession } from './useJobMonitorSession';

vi.mock('@/lib/auth', () => ({
  getAccessToken: vi.fn(() => 'access-token'),
  refreshAccessToken: vi.fn(),
}));

vi.mock('@/lib/api/jobs', () => ({
  createJobMonitorWebSocketUrl: vi.fn(() => 'ws://example.test/job-monitor'),
  getJob: vi.fn(() => new Promise(() => undefined)),
  isActiveJobStatus: (status: string | null | undefined) => (
    status === 'submitted' || status === 'pending' || status === 'running'
  ),
  isTerminalJobStatus: (status: string | null | undefined) => (
    status === 'completed' || status === 'failed' || status === 'cancelled'
  ),
  listJobEvents: vi.fn(() => new Promise(() => undefined)),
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
}

const statusLabels = {
  queued: 'Queued',
  running: 'Running',
  completed: 'Completed',
  failed: 'Failed',
  cancelled: 'Cancelled',
};

function renderJobMonitor(
  jobStatus: WorkflowState['jobStatus'],
  setWorkflow: Dispatch<SetStateAction<WorkflowState>>,
) {
  return renderHook(() => useJobMonitorSession({
    jobStatus,
    statusLabels,
    setWorkflow,
    setIsLoading: vi.fn(),
    checkVisualizationAvailability: vi.fn(async () => null),
  }));
}

describe('useJobMonitorSession WebSocket contract', () => {
  const originalWebSocket = globalThis.WebSocket;

  beforeEach(() => {
    vi.useFakeTimers();
    TestWebSocket.instances = [];
    Object.defineProperty(globalThis, 'WebSocket', {
      configurable: true,
      value: TestWebSocket,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    Object.defineProperty(globalThis, 'WebSocket', {
      configurable: true,
      value: originalWebSocket,
    });
  });

  it('subscribes as the first message, answers ping, and rejects another job identity', () => {
    const setWorkflow = vi.fn();
    const { result, unmount } = renderJobMonitor('running', setWorkflow);

    act(() => {
      result.current.startJobMonitoring('job-1', 'simulation-1');
    });

    const socket = TestWebSocket.instances[0];
    act(() => {
      socket.open();
    });

    expect(socket.sent.map(payload => JSON.parse(payload))).toEqual([{
      type: 'subscribe',
      channels: ['status', 'scalars'],
      image_fields: [],
    }]);

    act(() => {
      socket.receive({ type: 'ping' });
    });

    expect(JSON.parse(socket.sent[1])).toEqual({ type: 'pong' });

    act(() => {
      socket.receive({
        type: 'status',
        jobId: 'job-other',
        simulationId: 'simulation-1',
        state: 'running',
      });
    });

    expect(setWorkflow).not.toHaveBeenCalled();
    unmount();
  });

  it('preserves the terminal workflow snapshot when a stale active status arrives', () => {
    let workflow = {
      jobStatus: 'completed',
      stage: 'completed',
      progress: 100,
      currentStep: 'Completed',
      error: null,
    } as WorkflowState;
    const setWorkflow: Dispatch<SetStateAction<WorkflowState>> = vi.fn((updater) => {
      workflow = typeof updater === 'function' ? updater(workflow) : updater;
    });
    const { result, unmount } = renderJobMonitor('completed', setWorkflow);

    act(() => {
      result.current.startJobMonitoring('job-1', 'simulation-1');
      TestWebSocket.instances[0].open();
      TestWebSocket.instances[0].receive({
        type: 'status',
        jobId: 'job-1',
        simulationId: 'simulation-1',
        state: 'running',
        progress: 25,
        message: 'Stale running update',
      });
    });

    expect(workflow).toMatchObject({
      jobStatus: 'completed',
      stage: 'completed',
      progress: 100,
      currentStep: 'Completed',
      error: null,
    });
    unmount();
  });
});
