import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { SessionListCard } from './SessionListCard';
import {
  deleteChatSession,
  listChatSessions,
  updateChatSession,
  type ChatSessionSummary,
  type DeleteChatSessionResponse,
  type ListChatSessionsResponse,
} from '@/lib/api/chatSessions';
import { ApiError } from '@/lib/apiClient';

vi.mock('@/lib/api/chatSessions', () => ({
  deleteChatSession: vi.fn(),
  listChatSessions: vi.fn(),
  updateChatSession: vi.fn(),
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
  deletedMessageFeedbackCount: 0,
  deletedSimulationCount: 1,
  deletedJobCount: 0,
  deletedJobEventCount: 0,
  deletedResultCount: 0,
  deletedVisualizationCount: 0,
  labResultDeletions: [],
};

const renamedSession: ChatSessionSummary = {
  ...sessions[0],
  title: 'Renamed Session',
  updatedAt: '2026-05-15T00:10:00.000Z',
};

function makeSessionListResponse(
  items = sessions,
  overrides: Partial<Omit<ListChatSessionsResponse, 'items'>> = {},
): ListChatSessionsResponse {
  return {
    items,
    page: overrides.page ?? 1,
    size: overrides.size ?? 10,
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

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((promiseResolve, promiseReject) => {
    resolve = promiseResolve;
    reject = promiseReject;
  });
  return { promise, resolve, reject };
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
    vi.mocked(updateChatSession).mockResolvedValue(renamedSession);
  });

  it('loads the first server page on initial render', async () => {
    renderCard();

    await screen.findByText('Session A');

    expect(listChatSessions).toHaveBeenCalledWith({ page: 1, size: 10 });
  });

  it('ignores stale session list responses after refreshKey changes', async () => {
    const firstLoad = createDeferred<ListChatSessionsResponse>();
    const secondLoad = createDeferred<ListChatSessionsResponse>();
    vi.mocked(listChatSessions)
      .mockReturnValueOnce(firstLoad.promise)
      .mockReturnValueOnce(secondLoad.promise);

    const props = {
      currentSessionId: null,
      onSelect: vi.fn(),
      onNew: vi.fn(),
    };

    const { rerender } = render(
      <SessionListCard
        {...props}
        refreshKey={0}
      />,
    );

    rerender(
      <SessionListCard
        {...props}
        refreshKey={1}
      />,
    );

    secondLoad.resolve(makeSessionListResponse([sessions[1]], { total: 1 }));
    expect(await screen.findByText('Session B')).toBeInTheDocument();

    firstLoad.resolve(makeSessionListResponse([sessions[0]], { total: 1 }));

    await waitFor(() => {
      expect(screen.queryByText('Session A')).not.toBeInTheDocument();
    });
    expect(screen.getByText('Session B')).toBeInTheDocument();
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
        size: 10,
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
        total: 12,
      }))
      .mockResolvedValueOnce(makeSessionListResponse(sessions, {
        total: 12,
      }))
      .mockResolvedValueOnce(makeSessionListResponse([pageTwoSession], {
        page: 2,
        total: 12,
      }));

    renderCard();

    await screen.findByText('Session A');
    await user.type(screen.getByLabelText('세션 제목 검색'), 'Session{enter}');
    await waitFor(() => {
      expect(listChatSessions).toHaveBeenLastCalledWith({
        title: 'Session',
        page: 1,
        size: 10,
      });
    });

    await user.click(screen.getByTitle('다음'));

    await waitFor(() => {
      expect(listChatSessions).toHaveBeenLastCalledWith({
        title: 'Session',
        page: 2,
        size: 10,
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
    expect(listChatSessions).toHaveBeenLastCalledWith({ page: 1, size: 10 });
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
        size: 10,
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
        size: 10,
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

  it('enters rename mode and cancels without calling the API', async () => {
    const user = userEvent.setup();

    renderCard();

    await screen.findByText('Session A');
    await user.click(screen.getAllByTitle('세션 이름 변경')[0]);

    expect(screen.getByLabelText('Session A 세션 제목 변경')).toHaveValue('Session A');
    expect(screen.getByTitle('제목 저장')).toBeInTheDocument();
    expect(screen.getByTitle('제목 변경 취소')).toBeInTheDocument();

    await user.click(screen.getByTitle('제목 변경 취소'));

    expect(updateChatSession).not.toHaveBeenCalled();
    expect(screen.queryByLabelText('Session A 세션 제목 변경')).not.toBeInTheDocument();
    expect(screen.getByText('Session A')).toBeInTheDocument();
  });

  it('blocks empty and overlong rename titles before calling the API', async () => {
    const user = userEvent.setup();

    renderCard();

    await screen.findByText('Session A');
    await user.click(screen.getAllByTitle('세션 이름 변경')[0]);
    const input = screen.getByLabelText('Session A 세션 제목 변경');

    await user.clear(input);
    await user.click(screen.getByTitle('제목 저장'));

    expect(updateChatSession).not.toHaveBeenCalled();
    expect(screen.getByText('제목을 입력해주세요.')).toBeInTheDocument();

    fireEvent.change(input, { target: { value: 'x'.repeat(201) } });
    await user.click(screen.getByTitle('제목 저장'));

    expect(updateChatSession).not.toHaveBeenCalled();
    expect(screen.getByText('제목은 200자 이하로 입력해주세요.')).toBeInTheDocument();
  });

  it('exits rename mode without calling the API when the title is unchanged', async () => {
    const user = userEvent.setup();

    renderCard();

    await screen.findByText('Session A');
    await user.click(screen.getAllByTitle('세션 이름 변경')[0]);
    await user.click(screen.getByTitle('제목 저장'));

    expect(updateChatSession).not.toHaveBeenCalled();
    expect(screen.queryByLabelText('Session A 세션 제목 변경')).not.toBeInTheDocument();
  });

  it('renames a session, reloads the list, and calls onRenamed', async () => {
    const user = userEvent.setup();
    const onRenamed = vi.fn();
    vi.mocked(listChatSessions)
      .mockResolvedValueOnce(makeSessionListResponse(sessions))
      .mockResolvedValueOnce(makeSessionListResponse([renamedSession, sessions[1]], {
        total: 2,
      }));

    renderCard({ onRenamed });

    await screen.findByText('Session A');
    await user.click(screen.getAllByTitle('세션 이름 변경')[0]);
    const input = screen.getByLabelText('Session A 세션 제목 변경');
    await user.clear(input);
    await user.type(input, 'Renamed Session');
    await user.click(screen.getByTitle('제목 저장'));

    await waitFor(() => {
      expect(updateChatSession).toHaveBeenCalledWith('session-a', {
        title: 'Renamed Session',
      });
    });
    await waitFor(() => {
      expect(screen.getByText('Renamed Session')).toBeInTheDocument();
    });

    expect(listChatSessions).toHaveBeenLastCalledWith({ page: 1, size: 10 });
    expect(onRenamed).toHaveBeenCalledWith(sessions[0], renamedSession);
  });

  it('keeps the current search when reloading after rename', async () => {
    const user = userEvent.setup();
    vi.mocked(listChatSessions)
      .mockResolvedValueOnce(makeSessionListResponse(sessions))
      .mockResolvedValueOnce(makeSessionListResponse(sessions, {
        total: 2,
      }))
      .mockResolvedValueOnce(makeSessionListResponse([renamedSession], {
        total: 1,
      }));

    renderCard();

    await screen.findByText('Session A');
    await user.type(screen.getByLabelText('세션 제목 검색'), 'Session{enter}');
    await waitFor(() => {
      expect(listChatSessions).toHaveBeenLastCalledWith({
        title: 'Session',
        page: 1,
        size: 10,
      });
    });

    await user.click(screen.getAllByTitle('세션 이름 변경')[0]);
    const input = screen.getByLabelText('Session A 세션 제목 변경');
    await user.clear(input);
    await user.type(input, 'Renamed Session');
    await user.click(screen.getByTitle('제목 저장'));

    await waitFor(() => {
      expect(listChatSessions).toHaveBeenLastCalledWith({
        title: 'Session',
        page: 1,
        size: 10,
      });
    });
  });

  it('keeps edit mode and the typed title when rename fails', async () => {
    const user = userEvent.setup();
    vi.mocked(updateChatSession).mockRejectedValue(
      new ApiError(422, {
        error: {
          code: 'VALIDATION_ERROR',
          message: '제목은 200자 이하로 입력해주세요.',
        },
      }),
    );

    renderCard();

    await screen.findByText('Session A');
    await user.click(screen.getAllByTitle('세션 이름 변경')[0]);
    const input = screen.getByLabelText('Session A 세션 제목 변경');
    await user.clear(input);
    await user.type(input, 'Invalid Server Title');
    await user.click(screen.getByTitle('제목 저장'));

    expect(await screen.findByText('제목은 200자 이하로 입력해주세요.')).toBeInTheDocument();
    expect(screen.getByLabelText('Session A 세션 제목 변경')).toHaveValue('Invalid Server Title');
  });

  it('disables delete while a row is being renamed', async () => {
    const user = userEvent.setup();
    vi.mocked(updateChatSession).mockReturnValue(
      new Promise<ChatSessionSummary>(() => {}),
    );

    renderCard();

    await screen.findByText('Session A');
    await user.click(screen.getAllByTitle('세션 이름 변경')[0]);
    const input = screen.getByLabelText('Session A 세션 제목 변경');
    await user.clear(input);
    await user.type(input, 'Renamed Session');
    await user.click(screen.getByTitle('제목 저장'));

    await waitFor(() => {
      expect(updateChatSession).toHaveBeenCalled();
    });
    expect(screen.getAllByTitle('세션 삭제')[0]).toBeDisabled();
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
