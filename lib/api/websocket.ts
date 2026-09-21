import {
  getPfmApiBaseUrl,
  refreshAccessToken,
} from '../apiClient';
import { authTokenStorage } from '../authTokenStorage';
import { subscribeAuthSessionLost } from '../authSessionEvents';

export type WebSocketConnectionState =
  | 'connecting'
  | 'open'
  | 'reconnecting'
  | 'closed'
  | 'failed';

export interface WebSocketConnectionSnapshot {
  state: WebSocketConnectionState;
  reconnectAttempt: number;
  closeCode: number | null;
}

export interface WebSocketSubscription {
  close: (code?: number, reason?: string) => void;
  cleanup: () => void;
  getConnectionSnapshot: () => WebSocketConnectionSnapshot;
  sendText: (message: string) => boolean;
}

export type WebSocketQueryValue = string | number | boolean | null | undefined;

export interface ReconnectingWebSocketOptions<TMessage> {
  path: string;
  query?: Readonly<Record<string, WebSocketQueryValue>>;
  parseMessage: (payload: Record<string, unknown>) => TMessage;
  onMessage: (message: TMessage) => void;
  onConnectionStateChange?: (snapshot: WebSocketConnectionSnapshot) => void;
  onError?: (error: WebSocketClientError) => void;
  onOpen?: (subscription: Pick<WebSocketSubscription, 'sendText'>) => void;
  maxReconnectAttempts?: number;
  reconnectInitialDelayMs?: number;
  reconnectMaxDelayMs?: number;
  createSocket?: (url: string) => WebSocket;
  readAccessToken?: () => string | null;
  refreshAuthentication?: () => Promise<void>;
  random?: () => number;
}

export class WebSocketClientError extends Error {
  readonly code: string;
  readonly retryable: boolean;
  readonly details: { retryable: boolean };

  constructor(code: string, message: string, retryable = false) {
    super(message);
    this.name = 'WebSocketClientError';
    this.code = code;
    this.retryable = retryable;
    this.details = { retryable };
  }
}

const DEFAULT_MAX_RECONNECT_ATTEMPTS = 8;
const DEFAULT_RECONNECT_INITIAL_DELAY_MS = 1_000;
const DEFAULT_RECONNECT_MAX_DELAY_MS = 30_000;
const STABLE_CONNECTION_RESET_DELAY_MS = 5_000;
const NORMAL_CLOSE_CODES: ReadonlySet<number> = new Set([1000, 1001]);
const TERMINAL_REMOTE_CLOSE_CODES: ReadonlySet<number> = new Set([
  1002,
  1003,
  1007,
  1009,
  1010,
  // The Job monitor proxy uses this application close code when the client
  // does not complete its subscribe handshake within the protocol deadline.
  4000,
]);
const NON_RETRYABLE_SERVER_ERROR_CODES: ReadonlySet<string> = new Set([
  'UNAUTHORIZED',
  'EMAIL_VERIFICATION_REQUIRED',
  'FORBIDDEN',
  'NOT_FOUND',
  'CONFLICT',
  'VALIDATION_ERROR',
  'INVALID_WEBSOCKET_SUBSCRIPTION',
  'UPSTREAM_MESSAGE_FORMAT_ERROR',
  'UPSTREAM_MESSAGE_CONTRACT_ERROR',
  'WEBSOCKET_MESSAGE_FORMAT_ERROR',
  'WEBSOCKET_MESSAGE_CONTRACT_ERROR',
]);

interface WebSocketServerErrorSignal {
  code: string;
  message: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function getWebSocketBaseUrl(): string {
  const configuredBaseUrl = getPfmApiBaseUrl();
  if (configuredBaseUrl) return configuredBaseUrl;

  throw new WebSocketClientError(
    'WEBSOCKET_CONFIGURATION_ERROR',
    'PFM WebSocket base URL is not configured for a direct API connection.',
  );
}

function normalizeEndpointPath(path: string): string {
  if (!path.startsWith('/api/v1/') || path.includes('?') || path.includes('#')) {
    throw new WebSocketClientError(
      'WEBSOCKET_CONFIGURATION_ERROR',
      'PFM WebSocket endpoint path is invalid.',
    );
  }

  return path;
}

/**
 * Builds the direct API-server WebSocket URL. The returned value contains a
 * credential and must never be logged, persisted, or shown in an error UI.
 */
export function buildPfmWebSocketUrl(
  path: string,
  accessToken: string,
  query: Readonly<Record<string, WebSocketQueryValue>> = {},
): string {
  if (!accessToken) {
    throw new WebSocketClientError(
      'UNAUTHORIZED',
      'An access token is required for the WebSocket connection.',
    );
  }

  const endpointPath = normalizeEndpointPath(path);
  let url: URL;

  try {
    url = new URL(getWebSocketBaseUrl());
  } catch (error) {
    if (error instanceof WebSocketClientError) throw error;

    throw new WebSocketClientError(
      'WEBSOCKET_CONFIGURATION_ERROR',
      'PFM WebSocket base URL is invalid.',
    );
  }

  if (url.protocol === 'http:') {
    url.protocol = 'ws:';
  } else if (url.protocol === 'https:') {
    url.protocol = 'wss:';
  } else if (url.protocol !== 'ws:' && url.protocol !== 'wss:') {
    throw new WebSocketClientError(
      'WEBSOCKET_CONFIGURATION_ERROR',
      'PFM WebSocket base URL protocol is unsupported.',
    );
  }

  const basePath = url.pathname.replace(/\/+$/, '');
  url.pathname = `${basePath}${endpointPath}`.replace(/\/{2,}/g, '/');
  url.search = '';
  url.hash = '';

  Object.entries(query).forEach(([key, value]) => {
    if (key === 'accessToken' || value === undefined || value === null) return;
    url.searchParams.set(key, String(value));
  });
  url.searchParams.set('accessToken', accessToken);

  return url.toString();
}

function parseJsonObject(data: unknown): Record<string, unknown> {
  if (typeof data !== 'string') {
    throw new WebSocketClientError(
      'WEBSOCKET_MESSAGE_FORMAT_ERROR',
      'The WebSocket server returned a non-text message.',
    );
  }

  let payload: unknown;

  try {
    payload = JSON.parse(data);
  } catch {
    throw new WebSocketClientError(
      'WEBSOCKET_MESSAGE_FORMAT_ERROR',
      'The WebSocket server returned invalid JSON.',
    );
  }

  if (!isRecord(payload)) {
    throw new WebSocketClientError(
      'WEBSOCKET_MESSAGE_FORMAT_ERROR',
      'The WebSocket server message must be a JSON object.',
    );
  }

  return payload;
}

function readServerErrorSignal(
  payload: Record<string, unknown>,
): WebSocketServerErrorSignal | null {
  if (payload.type !== 'error') return null;

  if (typeof payload.code === 'string' && typeof payload.message === 'string') {
    return {
      code: payload.code,
      message: payload.message,
    };
  }

  if (
    isRecord(payload.data)
    && typeof payload.data.code === 'string'
    && typeof payload.data.message === 'string'
  ) {
    return {
      code: payload.data.code,
      message: payload.data.message,
    };
  }

  return null;
}

function getReconnectDelay(
  attempt: number,
  initialDelayMs: number,
  maximumDelayMs: number,
  random: () => number,
): number {
  const exponentialDelay = initialDelayMs * (2 ** Math.max(attempt - 1, 0));
  const randomValue = Math.min(Math.max(random(), 0), 1);
  const jitterMultiplier = 0.8 + (randomValue * 0.4);

  return Math.min(Math.round(exponentialDelay * jitterMultiplier), maximumDelayMs);
}

/** A close failure must never prevent the transport lifecycle from settling. */
function closeSocketSafely(
  socket: WebSocket | null,
  code?: number,
  reason?: string,
): void {
  if (!socket || socket.readyState >= 2) return;

  try {
    if (code === undefined) {
      socket.close();
    } else {
      socket.close(code, reason);
    }
  } catch {
    if (code === undefined) return;

    // Invalid caller input or an implementation-specific close failure must
    // not leave the public connection state stale. Retry without arguments,
    // which is always valid for browser WebSocket clients.
    try {
      socket.close();
    } catch {
      // The lifecycle owner has already detached this socket and invalidated
      // its generation. There is no stronger browser-side close primitive.
    }
  }
}

/**
 * Owns one authenticated browser WebSocket lifecycle. Abnormal closes use a
 * bounded exponential reconnect budget. Only a server UNAUTHORIZED error
 * followed by close code 1008 gets one HTTP token refresh; other policy and
 * protocol closes are terminal.
 */
export function createReconnectingWebSocket<TMessage>(
  options: ReconnectingWebSocketOptions<TMessage>,
): WebSocketSubscription {
  const maxReconnectAttempts = Math.max(
    0,
    options.maxReconnectAttempts ?? DEFAULT_MAX_RECONNECT_ATTEMPTS,
  );
  const reconnectInitialDelayMs = Math.max(
    0,
    options.reconnectInitialDelayMs ?? DEFAULT_RECONNECT_INITIAL_DELAY_MS,
  );
  const reconnectMaxDelayMs = Math.min(
    DEFAULT_RECONNECT_MAX_DELAY_MS,
    Math.max(reconnectInitialDelayMs, options.reconnectMaxDelayMs ?? DEFAULT_RECONNECT_MAX_DELAY_MS),
  );
  const readAccessToken = options.readAccessToken
    ?? (() => authTokenStorage.readAccessToken());
  const refreshAuthentication = options.refreshAuthentication
    ?? (async () => {
      await refreshAccessToken();
    });
  const createSocket = options.createSocket
    ?? ((url: string) => new WebSocket(url));
  const random = options.random ?? Math.random;

  let activeSocket: WebSocket | null = null;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let stableConnectionTimer: ReturnType<typeof setTimeout> | null = null;
  let reconnectAttempt = 0;
  let connectionGeneration = 0;
  let didRetryUnauthorized = false;
  let didReceiveAuthenticatedMessage = false;
  let didReceiveHealthyMessage = false;
  let didReachStableConnectionWindow = false;
  let lastServerErrorSignal: WebSocketServerErrorSignal | null = null;
  let isDisposed = false;
  let isTerminalFailure = false;
  let unsubscribeAuthSessionLost: (() => void) | null = null;
  let connectionSnapshot: WebSocketConnectionSnapshot = {
    state: 'connecting',
    reconnectAttempt: 0,
    closeCode: null,
  };

  const publishConnectionState = (
    state: WebSocketConnectionState,
    closeCode: number | null = null,
  ): void => {
    connectionSnapshot = {
      state,
      reconnectAttempt,
      closeCode,
    };

    try {
      options.onConnectionStateChange?.(connectionSnapshot);
    } catch {
      // Consumer callbacks cannot take ownership of the transport lifecycle.
    }
  };

  const publishError = (error: WebSocketClientError): void => {
    try {
      options.onError?.(error);
    } catch {
      // Consumer callbacks cannot take ownership of the transport lifecycle.
    }
  };

  const clearReconnectTimer = (): void => {
    if (reconnectTimer === null) return;

    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  };

  const clearStableConnectionTimer = (): void => {
    if (stableConnectionTimer === null) return;

    clearTimeout(stableConnectionTimer);
    stableConnectionTimer = null;
  };

  const detachAuthSessionListener = (): void => {
    const unsubscribe = unsubscribeAuthSessionLost;
    unsubscribeAuthSessionLost = null;

    try {
      unsubscribe?.();
    } catch {
      // Cleanup callbacks cannot take ownership of the transport lifecycle.
    }
  };

  const fail = (
    error: WebSocketClientError,
    observedCloseCode: number | null = null,
  ): void => {
    if (isTerminalFailure || isDisposed) return;

    isTerminalFailure = true;
    clearReconnectTimer();
    clearStableConnectionTimer();
    detachAuthSessionListener();
    connectionGeneration += 1;

    const socket = activeSocket;
    activeSocket = null;

    // Commit the terminal snapshot before invoking any consumer callback so
    // onError observers never see the preceding "open" state.
    connectionSnapshot = {
      state: 'failed',
      reconnectAttempt,
      closeCode: observedCloseCode,
    };
    publishError(error);
    publishConnectionState('failed', observedCloseCode);

    // Do not send a received protocol code such as 1002 back through the
    // browser API. An argument-free close starts a valid closing handshake
    // without introducing an unconfirmed application close-code contract.
    closeSocketSafely(socket);
  };

  const sendText = (message: string): boolean => {
    if (!activeSocket || activeSocket.readyState !== 1) return false;

    try {
      activeSocket.send(message);
      return true;
    } catch {
      publishError(new WebSocketClientError(
        'WEBSOCKET_SEND_ERROR',
        'The WebSocket message could not be sent.',
        true,
      ));
      return false;
    }
  };

  const subscription: WebSocketSubscription = {
    close: (code = 1000, reason = 'Client closed connection') => {
      if (isDisposed) return;

      isDisposed = true;
      clearReconnectTimer();
      clearStableConnectionTimer();
      detachAuthSessionListener();
      connectionGeneration += 1;

      const socket = activeSocket;
      activeSocket = null;

      publishConnectionState('closed', code);
      closeSocketSafely(socket, code, reason);
    },
    cleanup: () => {
      subscription.close();
    },
    getConnectionSnapshot: () => connectionSnapshot,
    sendText,
  };

  unsubscribeAuthSessionLost = subscribeAuthSessionLost(() => {
    subscription.close(1000, 'Authentication session ended');
  });

  const applyStableConnectionReset = (): void => {
    if (!didReachStableConnectionWindow) return;

    if (didReceiveAuthenticatedMessage) {
      didRetryUnauthorized = false;
    }
    if (!didReceiveHealthyMessage || reconnectAttempt === 0) return;

    reconnectAttempt = 0;
    connectionSnapshot = {
      ...connectionSnapshot,
      reconnectAttempt: 0,
    };
  };

  const scheduleReconnect = (closeCode: number): void => {
    if (isDisposed || isTerminalFailure) return;

    if (reconnectAttempt >= maxReconnectAttempts) {
      fail(new WebSocketClientError(
        'WEBSOCKET_RECONNECT_EXHAUSTED',
        'The WebSocket reconnect budget was exhausted.',
      ), closeCode);
      return;
    }

    reconnectAttempt += 1;
    const delayMs = getReconnectDelay(
      reconnectAttempt,
      reconnectInitialDelayMs,
      reconnectMaxDelayMs,
      random,
    );

    publishConnectionState('reconnecting', closeCode);
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      connect();
    }, delayMs);
  };

  const retryAfterUnauthorized = async (
    generation: number,
    closeCode: number,
  ): Promise<void> => {
    if (didRetryUnauthorized) {
      fail(new WebSocketClientError(
        'UNAUTHORIZED',
        'The refreshed WebSocket authentication was rejected.',
      ), closeCode);
      return;
    }

    didRetryUnauthorized = true;
    publishConnectionState('reconnecting', closeCode);

    try {
      await refreshAuthentication();
    } catch {
      if (isDisposed || generation !== connectionGeneration) return;

      fail(new WebSocketClientError(
        'UNAUTHORIZED',
        'WebSocket authentication could not be refreshed.',
      ), closeCode);
      return;
    }

    if (isDisposed || generation !== connectionGeneration) return;
    connect();
  };

  const handleClose = (
    event: CloseEvent,
    socket: WebSocket,
    generation: number,
  ): void => {
    if (activeSocket === socket) activeSocket = null;
    if (isDisposed || generation !== connectionGeneration || isTerminalFailure) return;
    clearStableConnectionTimer();

    if (event.code === 1008 && lastServerErrorSignal?.code === 'UNAUTHORIZED') {
      void retryAfterUnauthorized(generation, event.code);
      return;
    }

    if (NORMAL_CLOSE_CODES.has(event.code)) {
      detachAuthSessionListener();
      publishConnectionState('closed', event.code);
      return;
    }

    if (
      event.code === 1008
      || TERMINAL_REMOTE_CLOSE_CODES.has(event.code)
      || (
        lastServerErrorSignal !== null
        && NON_RETRYABLE_SERVER_ERROR_CODES.has(lastServerErrorSignal.code)
      )
    ) {
      const serverError = lastServerErrorSignal;
      fail(new WebSocketClientError(
        serverError?.code ?? (
          event.code === 1008
            ? 'WEBSOCKET_CONNECTION_ERROR'
            : 'WEBSOCKET_MESSAGE_CONTRACT_ERROR'
        ),
        serverError?.message ?? (
          event.code === 1008
            ? 'The WebSocket connection was rejected by server policy.'
            : 'The WebSocket connection ended because of a protocol error.'
        ),
      ), event.code);
      return;
    }

    scheduleReconnect(event.code);
  };

  function connect(): void {
    if (isDisposed || isTerminalFailure) return;

    clearReconnectTimer();
    clearStableConnectionTimer();
    connectionGeneration += 1;
    const generation = connectionGeneration;
    const accessToken = readAccessToken();
    didReceiveAuthenticatedMessage = false;
    didReceiveHealthyMessage = false;
    didReachStableConnectionWindow = false;
    lastServerErrorSignal = null;

    if (!accessToken) {
      fail(new WebSocketClientError(
        'UNAUTHORIZED',
        'An access token is required for the WebSocket connection.',
      ));
      return;
    }

    publishConnectionState(
      reconnectAttempt > 0 || didRetryUnauthorized ? 'reconnecting' : 'connecting',
    );

    let socket: WebSocket;

    try {
      const url = buildPfmWebSocketUrl(options.path, accessToken, options.query);
      socket = createSocket(url);
    } catch (error) {
      fail(error instanceof WebSocketClientError
        ? error
        : new WebSocketClientError(
          'WEBSOCKET_CONNECTION_ERROR',
          'The WebSocket connection could not be created.',
        ));
      return;
    }

    activeSocket = socket;

    socket.onopen = () => {
      if (isDisposed || generation !== connectionGeneration || activeSocket !== socket) {
        closeSocketSafely(socket, 1000, 'Stale connection');
        return;
      }

      publishConnectionState('open');
      stableConnectionTimer = setTimeout(() => {
        stableConnectionTimer = null;
        if (
          isDisposed
          || generation !== connectionGeneration
          || activeSocket !== socket
          || socket.readyState !== 1
        ) return;

        didReachStableConnectionWindow = true;
        applyStableConnectionReset();
      }, STABLE_CONNECTION_RESET_DELAY_MS);

      try {
        options.onOpen?.(subscription);
      } catch {
        fail(new WebSocketClientError(
          'WEBSOCKET_OPEN_HANDLER_ERROR',
          'The WebSocket initialization message could not be sent.',
        ));
      }
    };

    socket.onmessage = event => {
      if (isDisposed || generation !== connectionGeneration || activeSocket !== socket) return;

      let parsedMessage: TMessage;
      let payload: Record<string, unknown>;

      try {
        payload = parseJsonObject(event.data);
        parsedMessage = options.parseMessage(payload);
      } catch (error) {
        fail(error instanceof WebSocketClientError
          ? error
          : new WebSocketClientError(
            'WEBSOCKET_MESSAGE_CONTRACT_ERROR',
            'The WebSocket server message violated its public contract.',
          ));
        return;
      }

      const serverErrorSignal = readServerErrorSignal(payload);
      lastServerErrorSignal = serverErrorSignal;
      if (serverErrorSignal?.code !== 'UNAUTHORIZED') {
        didReceiveAuthenticatedMessage = true;
      }
      if (serverErrorSignal === null) {
        didReceiveHealthyMessage = true;
      }
      applyStableConnectionReset();

      try {
        options.onMessage(parsedMessage);
      } catch {
        publishError(new WebSocketClientError(
          'WEBSOCKET_CONSUMER_ERROR',
          'The WebSocket consumer could not apply a valid message.',
        ));
      }
    };

    socket.onerror = () => {
      if (isDisposed || generation !== connectionGeneration || activeSocket !== socket) return;

      publishError(new WebSocketClientError(
        'WEBSOCKET_CONNECTION_ERROR',
        'The WebSocket connection reported a transport error.',
        true,
      ));
    };

    socket.onclose = event => {
      handleClose(event, socket, generation);
    };
  }

  connect();

  return subscription;
}
