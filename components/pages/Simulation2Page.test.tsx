import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Simulation2Page } from './Simulation2Page';

const RESULT_ID = '22222222-2222-2222-2222-222222222222';
const VISUALIZATION_ID = '11111111-1111-1111-1111-111111111111';

const mocks = vi.hoisted(() => ({
  apiRequest: vi.fn(),
  listSimulationResults: vi.fn(),
  toast: vi.fn(),
}));

vi.mock('@/components/simulation/BugReportButton', () => ({
  BugReportButton: () => <button type="button">Bug report</button>,
}));

vi.mock('@/components/simulation/WorkspaceTabsCard', () => ({
  WorkspaceTabsCard: ({ onSelectResult }: { onSelectResult?: (result: any) => void }) => (
    <button
      type="button"
      data-testid="open-completed-result"
      onClick={() => onSelectResult?.({
        resultId: RESULT_ID,
        jobId: '33333333-3333-3333-3333-333333333333',
        status: 'completed',
        createdAt: '2026-04-01T00:00:00Z',
      })}
    >
      Open completed result
    </button>
  ),
}));

vi.mock('@/components/ui/scroll-area', async () => {
  const React = await vi.importActual<typeof import('react')>('react');

  return {
    ScrollArea: React.forwardRef<HTMLDivElement, { children: ReactNode }>(
      ({ children }, ref) => <div ref={ref}>{children}</div>,
    ),
    scrollScrollAreaToBottom: vi.fn(),
  };
});

vi.mock('@/lib/apiClient', () => ({
  ApiError: class ApiError extends Error {
    status: number;
    code: string;
    details: Record<string, unknown>;

    constructor(status = 500, body: any = {}) {
      super(body?.error?.message || 'API error');
      this.status = status;
      this.code = body?.error?.code || 'API_ERROR';
      this.details = body?.error?.details || {};
    }
  },
  apiRequest: mocks.apiRequest,
  getAuthHeaders: vi.fn(() => ({})),
  PFM_API_BASE_URL: 'http://pfm.test',
}));

vi.mock('@/lib/api/chatSessions', () => ({
  getChatSession: vi.fn(),
  getChatSessionMessages: vi.fn(),
}));

vi.mock('@/lib/api/simulations', () => ({
  getSimulation: vi.fn(),
  listSimulationJobs: vi.fn(),
  listSimulationResults: mocks.listSimulationResults,
}));

vi.mock('@/lib/auth', () => ({
  refreshAccessToken: vi.fn(),
}));

vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({ toast: mocks.toast }),
}));

class MockWebSocket {
  static instances: MockWebSocket[] = [];

  onopen: (() => void) | null = null;
  onmessage: ((event: MessageEvent) => void) | null = null;
  onclose: ((event: CloseEvent) => void) | null = null;
  onerror: (() => void) | null = null;
  send = vi.fn();
  close = vi.fn(() => {
    this.onclose?.({ code: 1000 } as CloseEvent);
  });

  constructor(public readonly url: string) {
    MockWebSocket.instances.push(this);
  }
}

type SyncOutcome =
  | { type: 'resolve'; data?: Record<string, unknown> }
  | { type: 'reject'; error: unknown };

function visualizationDetail(overrides: Record<string, unknown> = {}) {
  return {
    visualizationId: VISUALIZATION_ID,
    resultId: RESULT_ID,
    status: 'active',
    viewerUrl: 'http://viewer.test',
    websocketUrl: 'ws://viewer.test',
    fieldsAvailable: ['phase'],
    currentTimestep: 1,
    totalTimesteps: 2,
    ...overrides,
  };
}

function mockVisualizationFlow(syncOutcomes: SyncOutcome[]) {
  let syncIndex = 0;

  mocks.apiRequest.mockImplementation(async (path: string) => {
    if (path === `/api/v1/results/${RESULT_ID}/visualizations`) {
      return {
        visualizationId: VISUALIZATION_ID,
        resultId: RESULT_ID,
        status: 'created',
        viewerUrl: 'http://viewer.test',
        websocketUrl: 'ws://viewer.test',
        createdAt: '2026-04-01T00:00:00Z',
      };
    }

    if (path === `/api/v1/visualizations/${VISUALIZATION_ID}`) {
      const outcome = syncOutcomes[Math.min(syncIndex, syncOutcomes.length - 1)];
      syncIndex += 1;

      if (outcome?.type === 'reject') {
        throw outcome.error;
      }

      return visualizationDetail(outcome?.data);
    }

    return {};
  });
}

function createNotFoundError() {
  return {
    status: 404,
    code: 'NOT_FOUND',
    details: {},
  };
}

function createUpstreamError(upstreamStatus: number) {
  return {
    status: 502,
    code: 'UPSTREAM_LAB_ERROR',
    details: { upstreamStatus },
  };
}

function getCreateVisualizationCallCount() {
  return mocks.apiRequest.mock.calls.filter(([path]) => (
    path === `/api/v1/results/${RESULT_ID}/visualizations`
  )).length;
}

function getVisualizationSyncCallCount() {
  return mocks.apiRequest.mock.calls.filter(([path]) => (
    path === `/api/v1/visualizations/${VISUALIZATION_ID}`
  )).length;
}

async function flushAsyncWork() {
  for (let i = 0; i < 5; i += 1) {
    await act(async () => {
      await Promise.resolve();
    });
  }
}

async function openCompletedResult() {
  await act(async () => {
    fireEvent.click(screen.getByTestId('open-completed-result'));
  });
  await flushAsyncWork();
}

function mockSuccessfulChatSend() {
  mocks.apiRequest.mockImplementation(async (path: string) => {
    if (path === '/api/v1/chat-sessions') {
      return { sessionId: 'session-1' };
    }

    if (path === '/api/v1/chat-sessions/session-1/messages') {
      return {
        assistantMessage: { content: 'Assistant response' },
        simulationDraft: null,
      };
    }

    return {};
  });
}

function renderPage() {
  render(<Simulation2Page />);
  return screen.getByRole('textbox') as HTMLTextAreaElement;
}

describe('Simulation2Page chat input', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('WebSocket', MockWebSocket);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    MockWebSocket.instances = [];
    mocks.listSimulationResults.mockResolvedValue({ items: [] });
    mockSuccessfulChatSend();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('sends the chat message when Enter is pressed without Shift', async () => {
    const user = userEvent.setup();
    const textarea = renderPage();

    await user.type(textarea, 'Al-Si alloy{enter}');

    await waitFor(() => {
      expect(mocks.apiRequest).toHaveBeenCalledWith('/api/v1/chat-sessions', {
        method: 'POST',
        body: JSON.stringify({ title: 'Al-Si alloy' }),
      });
    });
    expect(mocks.apiRequest).toHaveBeenCalledWith('/api/v1/chat-sessions/session-1/messages', {
      method: 'POST',
      body: JSON.stringify({ content: 'Al-Si alloy' }),
    });
    expect(textarea).toHaveValue('');
  });

  it('keeps Shift+Enter as a newline without sending', async () => {
    const user = userEvent.setup();
    const textarea = renderPage();

    await user.type(textarea, 'line one');
    await user.keyboard('{Shift>}{Enter}{/Shift}');
    await user.type(textarea, 'line two');

    expect(mocks.apiRequest).not.toHaveBeenCalled();
    expect(textarea).toHaveValue('line one\nline two');
  });

  it('does not send while an IME composition Enter keydown is active', async () => {
    const user = userEvent.setup();
    const textarea = renderPage();
    await user.type(textarea, 'compose');

    const event = new KeyboardEvent('keydown', {
      key: 'Enter',
      bubbles: true,
      cancelable: true,
    });
    Object.defineProperty(event, 'isComposing', { value: true });

    fireEvent(textarea, event);

    expect(mocks.apiRequest).not.toHaveBeenCalled();
    expect(textarea).toHaveValue('compose');
  });

  it('stops visualization sync polling when the visualization detail is not found', async () => {
    vi.useFakeTimers();
    mockVisualizationFlow([{ type: 'reject', error: createNotFoundError() }]);
    renderPage();

    await openCompletedResult();

    expect(getCreateVisualizationCallCount()).toBe(1);
    expect(getVisualizationSyncCallCount()).toBe(1);
    expect(document.querySelector('iframe[src="http://viewer.test"]')).not.toBeInTheDocument();

    await act(async () => {
      vi.advanceTimersByTime(7000);
    });
    await flushAsyncWork();

    expect(getVisualizationSyncCallCount()).toBe(1);

    await openCompletedResult();

    expect(getCreateVisualizationCallCount()).toBe(2);
  });

  it('treats an upstream 404 wrapper as a stale visualization session', async () => {
    vi.useFakeTimers();
    mockVisualizationFlow([{ type: 'reject', error: createUpstreamError(404) }]);
    renderPage();

    await openCompletedResult();

    expect(getVisualizationSyncCallCount()).toBe(1);

    await act(async () => {
      vi.advanceTimersByTime(14_000);
    });
    await flushAsyncWork();

    expect(getVisualizationSyncCallCount()).toBe(1);
    expect(document.querySelector('iframe[src="http://viewer.test"]')).not.toBeInTheDocument();
  });

  it('keeps retrying visualization sync for non-stale server errors', async () => {
    vi.useFakeTimers();
    mockVisualizationFlow([
      { type: 'reject', error: createUpstreamError(500) },
      { type: 'resolve', data: { currentTimestep: 2 } },
    ]);
    renderPage();

    await openCompletedResult();

    expect(getVisualizationSyncCallCount()).toBe(1);
    expect(document.querySelector('iframe[src="http://viewer.test"]')).toBeInTheDocument();

    await act(async () => {
      vi.advanceTimersByTime(7000);
    });
    await flushAsyncWork();

    expect(getVisualizationSyncCallCount()).toBeGreaterThanOrEqual(2);
    expect(document.querySelector('iframe[src="http://viewer.test"]')).toBeInTheDocument();
  });
});
