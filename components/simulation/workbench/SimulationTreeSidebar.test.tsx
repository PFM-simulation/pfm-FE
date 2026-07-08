import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  deleteChatSession,
  listChatSessions,
  updateChatSession,
  type ChatSessionSummary,
  type DeleteChatSessionResponse,
  type ListChatSessionsResponse,
} from '@/lib/api/chatSessions';
import { listSimulationJobs } from '@/lib/api/jobs';
import { listSimulationResults } from '@/lib/api/results';
import { listSimulations, type SimulationSummary } from '@/lib/api/simulations';
import { SimulationTreeSidebar } from './SimulationTreeSidebar';

vi.mock('@/lib/api/chatSessions', () => ({
  deleteChatSession: vi.fn(),
  listChatSessions: vi.fn(),
  updateChatSession: vi.fn(),
}));

vi.mock('@/lib/api/simulations', () => ({
  listSimulations: vi.fn(),
}));

vi.mock('@/lib/api/jobs', () => ({
  listSimulationJobs: vi.fn(),
}));

vi.mock('@/lib/api/results', () => ({
  listSimulationResults: vi.fn(),
}));

const sessions: ChatSessionSummary[] = [
  {
    sessionId: 'session-a',
    title: 'Session A',
    status: 'active',
    linkedSimulationId: 'sim-a',
    createdAt: '2026-05-15T00:00:00.000Z',
    updatedAt: '2026-05-15T00:01:00.000Z',
  },
  {
    sessionId: 'session-b',
    title: 'Session B',
    status: 'active',
    linkedSimulationId: null,
    createdAt: '2026-05-15T00:02:00.000Z',
    updatedAt: '2026-05-15T00:03:00.000Z',
  },
];

const simulations: SimulationSummary[] = [
  {
    simulationId: 'sim-a',
    title: 'Session A',
    status: 'completed',
    createdAt: '2026-05-15T00:00:00.000Z',
    updatedAt: '2026-05-15T00:02:00.000Z',
    lastExecutedAt: '2026-05-15T00:02:00.000Z',
  },
];

const renamedSession: ChatSessionSummary = {
  ...sessions[0],
  title: 'Renamed Session',
  updatedAt: '2026-05-15T00:10:00.000Z',
};

const deleteResponse: DeleteChatSessionResponse = {
  sessionId: 'session-a',
  status: 'deleted',
  deletedSessionCount: 1,
  deletedMessageCount: 2,
  deletedSimulationCount: 1,
  deletedJobCount: 1,
  deletedJobEventCount: 0,
  deletedResultCount: 1,
  deletedVisualizationCount: 0,
  labResultDeletions: [],
};

function makeSessionListResponse(
  items = sessions,
  overrides: Partial<Omit<ListChatSessionsResponse, 'items'>> = {},
): ListChatSessionsResponse {
  return {
    items,
    page: overrides.page ?? 1,
    size: overrides.size ?? 5,
    total: overrides.total ?? items.length,
  };
}

function renderSidebar(
  overrides: Partial<ComponentProps<typeof SimulationTreeSidebar>> = {},
) {
  const props: ComponentProps<typeof SimulationTreeSidebar> = {
    currentSessionId: null,
    currentSimulationId: null,
    currentSimulationTitle: null,
    currentSimulationStatus: null,
    currentJobId: null,
    onSelectSession: vi.fn(),
    onNewSession: vi.fn(),
    onSelectSimulation: vi.fn(),
    onCancelJob: vi.fn(),
    ...overrides,
  };

  render(<SimulationTreeSidebar {...props} />);
  return props;
}

describe('SimulationTreeSidebar session actions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(listChatSessions).mockResolvedValue(makeSessionListResponse());
    vi.mocked(listSimulations).mockResolvedValue({
      items: simulations,
      page: 1,
      size: 100,
      total: simulations.length,
    });
    vi.mocked(listSimulationJobs).mockResolvedValue({ items: [] });
    vi.mocked(listSimulationResults).mockResolvedValue({ items: [] });
    vi.mocked(updateChatSession).mockResolvedValue(renamedSession);
    vi.mocked(deleteChatSession).mockResolvedValue(deleteResponse);
  });

  it('renames a chat session through the chat session helper', async () => {
    const user = userEvent.setup();
    const onRenamedSession = vi.fn();

    renderSidebar({ onRenamedSession });

    await screen.findByText('Session A');
    await user.click(screen.getAllByTitle('Rename session')[0]);
    await user.clear(screen.getByLabelText('Session A session title'));
    await user.type(screen.getByLabelText('Session A session title'), 'Renamed Session');
    await user.click(screen.getByTitle('Save title'));

    await waitFor(() => {
      expect(updateChatSession).toHaveBeenCalledWith('session-a', {
        title: 'Renamed Session',
      });
    });
    await waitFor(() => {
      expect(onRenamedSession).toHaveBeenCalledWith(sessions[0], renamedSession);
    });
  });

  it('deletes a chat session through the chat session helper', async () => {
    const user = userEvent.setup();
    const onDeletedSession = vi.fn();

    renderSidebar({ onDeletedSession });

    await screen.findByText('Session A');
    await user.click(screen.getAllByTitle('Delete session')[0]);
    await user.click(screen.getByRole('button', { name: '삭제' }));

    await waitFor(() => {
      expect(deleteChatSession).toHaveBeenCalledWith('session-a');
    });
    await waitFor(() => {
      expect(onDeletedSession).toHaveBeenCalledWith(sessions[0], deleteResponse);
    });
  });
});
