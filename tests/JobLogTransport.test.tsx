import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createReconnectingWebSocket, WebSocketClientError } from '@/lib/api/websocket';
import { useJobLog } from '@/components/simulation/workbench/useJobLog';
import { JobLogConsolePanel } from '@/components/simulation/workbench/JobLogConsolePanel';
import { getJobLogRecentLines, getJobLogSectionCount } from '@/lib/api/jobs';
import { subscribeJobMonitor } from '@/lib/api/jobMonitor';

vi.mock('@/lib/apiClient', async original => ({
  ...await original<typeof import('@/lib/apiClient')>(),
  getPfmApiBaseUrl: () => 'https://pfm.example.com',
}));
vi.mock('@/lib/api/jobs', async original => ({
  ...await original<typeof import('@/lib/api/jobs')>(),
  getJobLogSectionCount: vi.fn(),
  getJobLogRecentLines: vi.fn(),
}));
vi.mock('@/lib/api/jobMonitor', () => ({ subscribeJobMonitor: vi.fn() }));

class BrowserSocket {
  readyState = 1;
  onmessage: ((event: { data: string }) => void) | null = null;
  close = vi.fn((code: number) => {
    if (code !== 1000 && (code < 3000 || code > 4999)) {
      throw new DOMException('Invalid close code', 'InvalidAccessError');
    }
    this.readyState = 3;
  });
  send = vi.fn();
  emitMessage(data: string) { this.onmessage?.({ data }); }
}

afterEach(() => cleanup());
beforeEach(() => vi.resetAllMocks());

describe('Job log transport failures', () => {
  it('waits for an explicit refresh before reading a Job log or opening its log socket', async () => {
    vi.mocked(getJobLogSectionCount).mockResolvedValue({ total_sections: 0 });
    vi.mocked(getJobLogRecentLines).mockResolvedValue({ log: 'one line', total_lines: 1 });
    const { result, rerender } = renderHook(
      ({ jobId }) => useJobLog({ jobId, enabled: true, follow: true, manualRefreshOnly: true }),
      { initialProps: { jobId: 'manual-log-a' } },
    );

    expect(result.current.isLoading).toBe(false);
    expect(result.current.isFollowing).toBe(false);
    expect(getJobLogSectionCount).not.toHaveBeenCalled();
    expect(getJobLogRecentLines).not.toHaveBeenCalled();
    expect(subscribeJobMonitor).not.toHaveBeenCalled();

    await act(async () => { await result.current.refresh(); });
    expect(result.current.data?.log).toBe('one line');
    expect(getJobLogRecentLines).toHaveBeenCalledTimes(1);
    expect(subscribeJobMonitor).not.toHaveBeenCalled();

    vi.mocked(getJobLogSectionCount).mockClear();
    vi.mocked(getJobLogRecentLines).mockClear();
    rerender({ jobId: 'manual-log-b' });
    expect(result.current.data).toBeNull();
    expect(getJobLogSectionCount).not.toHaveBeenCalled();
    expect(getJobLogRecentLines).not.toHaveBeenCalled();
    expect(subscribeJobMonitor).not.toHaveBeenCalled();
  });

  it('loads older logs only after the explicit button is selected', async () => {
    const onLoadOlder = vi.fn().mockResolvedValue(true);
    render(<JobLogConsolePanel
      open
      onOpenChange={vi.fn()}
      jobId="manual-older-job"
      jobTargets={[]}
      selectedJobTargetId={null}
      automaticJobTargetId={null}
      isJobTargetsLoading={false}
      jobTargetsError={null}
      data={{ jobId: 'manual-older-job', log: 'latest line', totalLines: 1, loadedSectionCount: 1 }}
      error={null}
      olderError={null}
      isLoading={false}
      isRefreshing={false}
      isLoadingOlder={false}
      isFollowing={false}
      hasOlder
      olderLoadVersion={0}
      onJobTargetChange={vi.fn()}
      onRefresh={vi.fn()}
      onLoadOlder={onLoadOlder}
    />);

    const viewport = screen.getByLabelText('랩서버 로그 내용').parentElement;
    expect(viewport).not.toBeNull();
    fireEvent.scroll(viewport!, { target: { scrollTop: 0 } });
    expect(onLoadOlder).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: '이전 로그 불러오기' }));
    await waitFor(() => expect(onLoadOlder).toHaveBeenCalledTimes(1));
  });

  it('reports malformed monitor frames after sending a browser-valid close code', () => {
    const socket = new BrowserSocket();
    const onError = vi.fn();
    const subscription = createReconnectingWebSocket({
      path: '/api/v1/jobs/job/monitor/ws',
      readAccessToken: () => 'test-token',
      createSocket: () => socket as unknown as WebSocket,
      parseMessage: payload => payload,
      onMessage: vi.fn(),
      onError,
    });

    expect(() => socket.emitMessage('invalid JSON')).not.toThrow();
    expect(socket.close).toHaveBeenCalledWith(4002, 'Connection failed');
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({
      code: 'WEBSOCKET_MESSAGE_FORMAT_ERROR',
    }));
    expect(subscription.getConnectionSnapshot().state).toBe('failed');
  });

  it('keeps a recovered REST log clear during a retryable socket error and shows terminal failures', async () => {
    vi.mocked(getJobLogSectionCount).mockResolvedValue({ total_sections: 0 });
    vi.mocked(getJobLogRecentLines).mockResolvedValue({ log: '', total_lines: 0 });
    vi.mocked(subscribeJobMonitor).mockReturnValue({ cleanup: vi.fn() } as never);
    const { result } = renderHook(() => useJobLog({ jobId: 'transport-test-job', enabled: true, follow: true }));
    await waitFor(() => expect(result.current.data).not.toBeNull());
    const callbacks = vi.mocked(subscribeJobMonitor).mock.calls[0][1];

    act(() => callbacks.onError?.(new WebSocketClientError(
      'WEBSOCKET_CONNECTION_ERROR', 'Temporary transport error', true,
    )));
    expect(result.current.error).toBeNull();

    act(() => callbacks.onError?.(new WebSocketClientError(
      'WEBSOCKET_RECONNECT_EXHAUSTED', 'Reconnect budget exhausted',
    )));
    expect(result.current.error).toMatchObject({ code: 'WEBSOCKET_RECONNECT_EXHAUSTED' });

    act(() => callbacks.onEvent({ type: 'subscribed' } as never));
    await waitFor(() => expect(result.current.error).toBeNull());
  });
});
