import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  createChatSession,
  listChatSessions,
  type ChatSessionSummary,
} from '@/lib/api/chatSessions';
import { ChatSessionEntryGate } from './ChatSessionEntryGate';

const routerReplace = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    replace: routerReplace,
  }),
}));

vi.mock('@/lib/api/chatSessions', () => ({
  createChatSession: vi.fn(),
  listChatSessions: vi.fn(),
}));

const latestSession: ChatSessionSummary = {
  sessionId: 'session-latest',
  title: 'Latest session',
  status: 'active',
  linkedSimulationId: null,
  createdAt: '2026-07-24T01:00:00.000+09:00',
  updatedAt: '2026-07-24T02:00:00.000+09:00',
};

describe('ChatSessionEntryGate', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('opens the latest updated chat session when the route has no session', async () => {
    vi.mocked(listChatSessions).mockResolvedValue({
      items: [latestSession],
      page: 1,
      size: 1,
      total: 3,
    });

    render(<ChatSessionEntryGate />);

    await waitFor(() => {
      expect(listChatSessions).toHaveBeenCalledWith({ page: 1, size: 1 });
      expect(routerReplace).toHaveBeenCalledWith('/simulation2?session=session-latest');
    });
  });

  it('shows only the centered create-session action when there are no sessions', async () => {
    vi.mocked(listChatSessions).mockResolvedValue({
      items: [],
      page: 1,
      size: 1,
      total: 0,
    });

    render(<ChatSessionEntryGate />);

    const emptyState = await screen.findByTestId('chat-session-empty-state');
    const buttons = within(emptyState).getAllByRole('button');

    expect(buttons).toHaveLength(1);
    expect(buttons[0]).toHaveAccessibleName('Create session');
    expect(within(emptyState).queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('creates a named session through the dialog and opens it', async () => {
    const user = userEvent.setup();
    vi.mocked(listChatSessions).mockResolvedValue({
      items: [],
      page: 1,
      size: 1,
      total: 0,
    });
    vi.mocked(createChatSession).mockResolvedValue(latestSession);

    render(<ChatSessionEntryGate />);

    const createButton = await screen.findByRole('button', { name: 'Create session' });
    await user.click(createButton);

    const dialog = screen.getByRole('dialog', { name: 'Create a new session' });
    const titleInput = within(dialog).getByRole('textbox', { name: 'Session title' });
    expect(titleInput).toHaveFocus();

    await user.type(titleInput, '  Latest session  ');
    await user.click(within(dialog).getByRole('button', { name: 'Create and open' }));

    await waitFor(() => {
      expect(createChatSession).toHaveBeenCalledWith({ title: 'Latest session' });
      expect(routerReplace).toHaveBeenCalledWith('/simulation2?session=session-latest');
    });
  });

  it('restores focus to the centered create action when the dialog closes', async () => {
    const user = userEvent.setup();
    vi.mocked(listChatSessions).mockResolvedValue({
      items: [],
      page: 1,
      size: 1,
      total: 0,
    });

    render(<ChatSessionEntryGate />);

    const createButton = await screen.findByRole('button', { name: 'Create session' });
    await user.click(createButton);
    expect(screen.getByRole('dialog', { name: 'Create a new session' })).toBeInTheDocument();

    await user.keyboard('{Escape}');

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Create a new session' })).not.toBeInTheDocument();
      expect(createButton).toHaveFocus();
    });
  });
});
