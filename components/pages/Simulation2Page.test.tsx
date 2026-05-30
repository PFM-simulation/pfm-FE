import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { Simulation2Page } from './Simulation2Page';

const mocks = vi.hoisted(() => ({
  apiRequest: vi.fn(),
  listSimulationResults: vi.fn(),
  toast: vi.fn(),
}));

vi.mock('@/components/simulation/BugReportButton', () => ({
  BugReportButton: () => <button type="button">Bug report</button>,
}));

vi.mock('@/components/simulation/WorkspaceTabsCard', () => ({
  WorkspaceTabsCard: () => <div data-testid="workspace-tabs" />,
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
    mocks.listSimulationResults.mockResolvedValue({ items: [] });
    mockSuccessfulChatSend();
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
});
