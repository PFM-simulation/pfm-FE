import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createReconnectingWebSocket,
  WebSocketClientError,
  type WebSocketConnectionSnapshot,
} from '@/lib/api/websocket';

vi.mock('@/lib/apiClient', () => ({
  getPfmApiBaseUrl: () => 'https://api.example.test',
  refreshAccessToken: vi.fn(),
}));

class MockWebSocket {
  readyState: number = WebSocket.CONNECTING;
  onopen: WebSocket['onopen'] = null;
  onmessage: WebSocket['onmessage'] = null;
  onerror: WebSocket['onerror'] = null;
  onclose: WebSocket['onclose'] = null;
  readonly close = vi.fn<(code?: number, reason?: string) => void>();
  readonly send = vi.fn<(data: string) => void>();

  open(): void {
    this.readyState = WebSocket.OPEN;
    this.onopen?.call(this as unknown as WebSocket, new Event('open'));
  }

  message(data: unknown): void {
    this.onmessage?.call(
      this as unknown as WebSocket,
      new MessageEvent('message', { data }),
    );
  }

  remoteClose(code: number, reason = ''): void {
    this.readyState = WebSocket.CLOSED;
    this.onclose?.call(
      this as unknown as WebSocket,
      new CloseEvent('close', { code, reason }),
    );
  }
}

function createHarness(overrides: {
  socket?: MockWebSocket;
  parseMessage?: (payload: Record<string, unknown>) => Record<string, unknown>;
  onOpen?: () => void;
} = {}) {
  const socket = overrides.socket ?? new MockWebSocket();
  const states: WebSocketConnectionSnapshot[] = [];
  const errors: WebSocketClientError[] = [];
  const onMessage = vi.fn();
  const createSocket = vi.fn(() => socket as unknown as WebSocket);
  const subscription = createReconnectingWebSocket({
    path: '/api/v1/results/result-1/events/ws',
    readAccessToken: () => 'access-token',
    createSocket,
    parseMessage: overrides.parseMessage ?? (payload => payload),
    onMessage,
    onOpen: overrides.onOpen,
    onError: error => errors.push(error),
    onConnectionStateChange: snapshot => states.push(snapshot),
  });

  return { socket, states, errors, onMessage, createSocket, subscription };
}

describe('browser WebSocket terminal failure handling', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('preserves the original message error and failed state when close itself throws', async () => {
    const socket = new MockWebSocket();
    socket.close.mockImplementation(() => {
      throw new DOMException('The close code is invalid.', 'InvalidAccessError');
    });
    const harness = createHarness({ socket });

    socket.open();
    socket.message('{not-json');

    expect(harness.errors).toHaveLength(1);
    expect(harness.errors[0]).toMatchObject({
      code: 'WEBSOCKET_MESSAGE_FORMAT_ERROR',
      message: 'The WebSocket server returned invalid JSON.',
    });
    expect(harness.states.map(snapshot => snapshot.state)).toEqual([
      'connecting',
      'open',
      'failed',
    ]);
    expect(harness.subscription.getConnectionSnapshot()).toMatchObject({
      state: 'failed',
      closeCode: null,
    });
    expect(socket.close).toHaveBeenCalledTimes(1);
    expect(socket.close).toHaveBeenCalledWith();
    expect(harness.subscription.sendText('ignored')).toBe(false);

    await vi.advanceTimersByTimeAsync(60_000);
    expect(harness.createSocket).toHaveBeenCalledTimes(1);
  });

  it('delivers the exact contract error once and uses an argument-free browser close', () => {
    const contractError = new WebSocketClientError(
      'WEBSOCKET_MESSAGE_CONTRACT_ERROR',
      'sequence must increase',
    );
    const harness = createHarness({
      parseMessage: () => { throw contractError; },
    });

    harness.socket.open();
    harness.socket.message('{"type":"updated","sequence":1}');
    harness.socket.message('{"type":"updated","sequence":2}');

    expect(harness.errors).toEqual([contractError]);
    expect(harness.onMessage).not.toHaveBeenCalled();
    expect(harness.socket.close).toHaveBeenCalledTimes(1);
    expect(harness.socket.close).toHaveBeenCalledWith();
    expect(harness.subscription.getConnectionSnapshot().state).toBe('failed');
  });

  it('records a received 1002 without trying to send that reserved code', () => {
    const harness = createHarness();

    harness.socket.open();
    harness.socket.remoteClose(1002, 'Protocol error');

    expect(harness.errors).toHaveLength(1);
    expect(harness.errors[0].code).toBe('WEBSOCKET_MESSAGE_CONTRACT_ERROR');
    expect(harness.subscription.getConnectionSnapshot()).toMatchObject({
      state: 'failed',
      closeCode: 1002,
    });
    expect(harness.socket.close).not.toHaveBeenCalled();
  });

  it('settles explicit close state even if the browser rejects the close arguments', () => {
    const socket = new MockWebSocket();
    socket.close.mockImplementation(() => {
      throw new DOMException('The close code is invalid.', 'InvalidAccessError');
    });
    const harness = createHarness({ socket });

    socket.open();
    harness.subscription.close(1002, 'Invalid client close');

    expect(harness.subscription.getConnectionSnapshot()).toMatchObject({
      state: 'closed',
      closeCode: 1002,
    });
    expect(socket.close).toHaveBeenNthCalledWith(1, 1002, 'Invalid client close');
    expect(socket.close).toHaveBeenNthCalledWith(2);
  });
});
