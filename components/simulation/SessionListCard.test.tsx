import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { SessionListCard } from './SessionListCard';
import {
  deleteChatSession,
  listChatSessions,
  type ChatSessionSummary,
  type DeleteChatSessionResponse,
  type ListChatSessionsResponse,
} from '@/lib/api/chatSessions';
import { ApiError } from '@/lib/apiClient';

vi.mock('@/lib/api/chatSessions', () => ({
  deleteChatSession: vi.fn(),
  listChatSessions: vi.fn(),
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

const deleteResponse: DeleteChatSessionResponse = {
  sessionId: 'session-a',
  status: 'deleted',
  deletedSessionCount: 1,
  deletedMessageCount: 2,
  deletedSimulationCount: 1,
  deletedJobCount: 0,
  deletedJobEventCount: 0,
  deletedResultCount: 0,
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

function mockSessionList(
  items = sessions,
  overrides: Partial<Omit<ListChatSessionsResponse, 'items'>> = {},
) {
  vi.mocked(listChatSessions).mockResolvedValue(
    makeSessionListResponse(items, overrides),
  );
}

function renderCard(overrides: Partial<ComponentProps<typeof SessionListCard>> = {}) {
  const props = {
    currentSessionId: null,
    onSelect: vi.fn(),
    onNew: vi.fn(),
    ...overrides,
  };

  render(<SessionListCard {...props} />);
  return props;
}

describe('SessionListCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSessionList();
    vi.mocked(deleteChatSession).mockResolvedValue(deleteResponse);
  });

  it('loads the first server page on initial render', async () => {
    renderCard();

    await screen.findByText('Session A');

    expect(listChatSessions).toHaveBeenCalledWith({ page: 1, size: 5 });
  });

  it('searches sessions by title when Enter is pressed', async () => {
    const user = userEvent.setup();
    vi.mocked(listChatSessions)
      .mockResolvedValueOnce(makeSessionListResponse(sessions))
      .mockResolvedValueOnce(makeSessionListResponse([sessions[0]], {
        total: 1,
      }));

    renderCard();

    await screen.findByText('Session A');
    await user.type(screen.getByLabelText('세션 제목 검색'), 'Session A{enter}');

    await waitFor(() => {
      expect(listChatSessions).toHaveBeenLastCalledWith({
        title: 'Session A',
        page: 1,
        size: 5,
      });
    });
  });

  it('shows an empty search result state', async () => {
    const user = userEvent.setup();
    vi.mocked(listChatSessions)
      .mockResolvedValueOnce(makeSessionListResponse(sessions))
      .mockResolvedValueOnce(makeSessionListResponse([], {
        total: 0,
      }));

    renderCard();

    await screen.findByText('Session A');
    await user.type(screen.getByLabelText('세션 제목 검색'), 'Missing{enter}');

    expect(await screen.findByText('검색 결과가 없습니다.')).toBeInTheDocument();
  });

  it('keeps the search title when moving to the next page', async () => {
    const user = userEvent.setup();
    const pageTwoSession: ChatSessionSummary = {
      sessionId: 'session-c',
      title: 'Session C',
      status: 'active',
      linkedSimulationId: null,
      createdAt: '2026-05-15T00:04:00.000Z',
      updatedAt: '2026-05-15T00:05:00.000Z',
    };

    vi.mocked(listChatSessions)
      .mockResolvedValueOnce(makeSessionListResponse(sessions, {
        total: 7,
      }))
      .mockResolvedValueOnce(makeSessionListResponse(sessions, {
        total: 7,
      }))
      .mockResolvedValueOnce(makeSessionListResponse([pageTwoSession], {
        page: 2,
        total: 7,
      }));

    renderCard();

    await screen.findByText('Session A');
    await user.type(screen.getByLabelText('세션 제목 검색'), 'Session{enter}');
    await waitFor(() => {
      expect(listChatSessions).toHaveBeenLastCalledWith({
        title: 'Session',
        page: 1,
        size: 5,
      });
    });

    await user.click(screen.getByTitle('다음'));

    await waitFor(() => {
      expect(listChatSessions).toHaveBeenLastCalledWith({
        title: 'Session',
        page: 2,
        size: 5,
      });
    });
    expect(await screen.findByText('Session C')).toBeInTheDocument();
  });

  it('opens a confirmation dialog when the delete button is clicked', async () => {
    const user = userEvent.setup();

    renderCard();

    await screen.findByText('Session A');
    await user.click(screen.getAllByTitle('세션 삭제')[0]);

    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    expect(screen.getByText('세션을 삭제할까요?')).toBeInTheDocument();
  });

  it('does not delete when the confirmation dialog is cancelled', async () => {
    const user = userEvent.setup();

    renderCard();

    await screen.findByText('Session A');
    await user.click(screen.getAllByTitle('세션 삭제')[0]);
    await user.click(screen.getByRole('button', { name: '취소' }));

    expect(deleteChatSession).not.toHaveBeenCalled();
    expect(screen.getByText('Session A')).toBeInTheDocument();
  });

  it('deletes a session, removes it from the list, and calls onDeleted', async () => {
    const user = userEvent.setup();
    const onDeleted = vi.fn();
    vi.mocked(listChatSessions)
      .mockResolvedValueOnce(makeSessionListResponse(sessions))
      .mockResolvedValueOnce(makeSessionListResponse([sessions[1]], {
        total: 1,
      }));

    renderCard({ onDeleted });

    await screen.findByText('Session A');
    await user.click(screen.getAllByTitle('세션 삭제')[0]);
    await user.click(screen.getByRole('button', { name: '삭제' }));

    await waitFor(() => {
      expect(deleteChatSession).toHaveBeenCalledWith('session-a');
    });
    await waitFor(() => {
      expect(screen.queryByText('Session A')).not.toBeInTheDocument();
    });

    expect(screen.getByText('Session B')).toBeInTheDocument();
    expect(listChatSessions).toHaveBeenLastCalledWith({ page: 1, size: 5 });
    expect(onDeleted).toHaveBeenCalledWith(sessions[0], deleteResponse);
  });

  it('reloads the current search after deleting a session', async () => {
    const user = userEvent.setup();
    const onDeleted = vi.fn();
    vi.mocked(listChatSessions)
      .mockResolvedValueOnce(makeSessionListResponse(sessions))
      .mockResolvedValueOnce(makeSessionListResponse(sessions, {
        total: 2,
      }))
      .mockResolvedValueOnce(makeSessionListResponse([sessions[1]], {
        total: 1,
      }));

    renderCard({ onDeleted });

    await screen.findByText('Session A');
    await user.type(screen.getByLabelText('세션 제목 검색'), 'Session{enter}');
    await waitFor(() => {
      expect(listChatSessions).toHaveBeenLastCalledWith({
        title: 'Session',
        page: 1,
        size: 5,
      });
    });

    await user.click(screen.getAllByTitle('세션 삭제')[0]);
    await user.click(screen.getByRole('button', { name: '삭제' }));

    await waitFor(() => {
      expect(deleteChatSession).toHaveBeenCalledWith('session-a');
    });
    await waitFor(() => {
      expect(listChatSessions).toHaveBeenLastCalledWith({
        title: 'Session',
        page: 1,
        size: 5,
      });
    });

    expect(screen.queryByText('Session A')).not.toBeInTheDocument();
    expect(screen.getByText('Session B')).toBeInTheDocument();
    expect(onDeleted).toHaveBeenCalledWith(sessions[0], deleteResponse);
  });

  it('does not select a session when the delete button is clicked', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();

    renderCard({ onSelect });

    await screen.findByText('Session A');
    await user.click(screen.getAllByTitle('세션 삭제')[0]);

    expect(onSelect).not.toHaveBeenCalled();
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
  });

  it('keeps the session and shows an error when delete returns 409', async () => {
    const user = userEvent.setup();
    vi.mocked(deleteChatSession).mockRejectedValue(
      new ApiError(409, {
        error: {
          code: 'CONFLICT',
          message: '실행 중인 작업이 있어 삭제할 수 없습니다.',
        },
      }),
    );

    renderCard();

    await screen.findByText('Session A');
    await user.click(screen.getAllByTitle('세션 삭제')[0]);
    await user.click(screen.getByRole('button', { name: '삭제' }));

    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText('실행 중인 작업이 있어 삭제할 수 없습니다.')).toBeInTheDocument();
    expect(screen.getByText('Session A')).toBeInTheDocument();
  });
});
