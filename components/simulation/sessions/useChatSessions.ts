'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  deleteChatSession,
  listChatSessions,
  updateChatSession,
  type ChatSessionDeletionType,
  type ChatSessionSummary,
  type DeleteChatSessionResponse,
  type ListChatSessionsResponse,
  type UpdateChatSessionResponse,
} from '@/lib/api/chatSessions';
import { ApiError } from '@/lib/apiClient';
import { CHAT_SESSION_PAGE_SIZE } from './simulationListConstants';

export { CHAT_SESSION_PAGE_SIZE } from './simulationListConstants';

interface UseChatSessionsOptions {
  refreshKey?: number;
}

interface RenameError {
  sessionId: string;
  message: string;
}

interface RenameSessionResult {
  updated: UpdateChatSessionResponse | null;
  skipped: boolean;
}

interface UseChatSessionsResult {
  sessions: ChatSessionSummary[] | null;
  visible: ChatSessionSummary[];
  total: number;
  error: string | null;
  loading: boolean;
  page: number;
  safePage: number;
  totalPages: number;
  showPagination: boolean;
  hasCommittedSearch: boolean;
  searchTerm: string;
  committedTitle: string;
  deletingSessionId: string | null;
  renamingSessionId: string | null;
  renameError: RenameError | null;
  clearRenameError: () => void;
  refreshCurrentPage: () => void;
  submitSearch: () => void;
  updateSearchTerm: (value: string) => void;
  clearSearch: () => void;
  goToPage: (targetPage: number) => void;
  deleteSession: (
    session: ChatSessionSummary,
    deletionType: ChatSessionDeletionType,
  ) => Promise<DeleteChatSessionResponse | null>;
  renameSession: (
    session: ChatSessionSummary,
    titleInput: string,
  ) => Promise<RenameSessionResult>;
}

interface LoadSessionsOptions {
  inFlightKey?: string;
}

function buildListParams(title: string, page: number) {
  const trimmedTitle = title.trim();
  return trimmedTitle
    ? { title: trimmedTitle, page, size: CHAT_SESSION_PAGE_SIZE }
    : { page, size: CHAT_SESSION_PAGE_SIZE };
}

function normalizeListResponse(
  response: ListChatSessionsResponse,
  fallbackPage: number,
): ListChatSessionsResponse {
  return {
    items: response.items,
    page: response.page ?? fallbackPage,
    size: response.size ?? CHAT_SESSION_PAGE_SIZE,
    total: response.total ?? response.items.length,
  };
}

function getListErrorMessage(error: unknown) {
  return error instanceof ApiError
    ? error.message
    : '세션 목록을 불러오지 못했습니다.';
}

function getDeleteErrorMessage(error: unknown) {
  return error instanceof ApiError
    ? error.message
    : '세션을 삭제하지 못했습니다.';
}

function getRenameErrorMessage(error: unknown) {
  return error instanceof ApiError
    ? error.message
    : '세션 제목을 변경하지 못했습니다.';
}

export function useChatSessions({
  refreshKey,
}: UseChatSessionsOptions = {}): UseChatSessionsResult {
  const [sessions, setSessions] = useState<ChatSessionSummary[] | null>(null);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [searchTerm, setSearchTerm] = useState('');
  const [committedTitle, setCommittedTitle] = useState('');
  const [deletingSessionId, setDeletingSessionId] = useState<string | null>(null);
  const [renamingSessionId, setRenamingSessionId] = useState<string | null>(null);
  const [renameError, setRenameError] = useState<RenameError | null>(null);

  const requestSeqRef = useRef(0);
  const committedTitleRef = useRef('');
  const pageRef = useRef(1);
  const totalRef = useRef(0);
  const deletingSessionIdRef = useRef<string | null>(null);
  const sessionsRef = useRef<ChatSessionSummary[] | null>(null);
  const listRequestsByKeyRef = useRef(
    new Map<string, Promise<ListChatSessionsResponse>>(),
  );

  useEffect(() => {
    pageRef.current = page;
  }, [page]);

  useEffect(() => {
    totalRef.current = total;
  }, [total]);

  const loadSessions = useCallback(async (
    targetPage = 1,
    title = '',
    { inFlightKey }: LoadSessionsOptions = {},
  ): Promise<ListChatSessionsResponse | null> => {
    let resolvedTargetPage = targetPage;
    const requestSeq = requestSeqRef.current + 1;
    requestSeqRef.current = requestSeq;
    setLoading(true);
    setError(null);

    try {
      const requestKey = inFlightKey
        ? `${inFlightKey}:${resolvedTargetPage}:${title.trim()}`
        : null;
      let request = requestKey
        ? listRequestsByKeyRef.current.get(requestKey)
        : undefined;

      if (!request) {
        request = listChatSessions(buildListParams(title, resolvedTargetPage))
          .then(response => normalizeListResponse(response, resolvedTargetPage));

        if (requestKey) {
          listRequestsByKeyRef.current.set(requestKey, request);
          const clearRequest = () => {
            if (listRequestsByKeyRef.current.get(requestKey) === request) {
              listRequestsByKeyRef.current.delete(requestKey);
            }
          };
          void request.then(clearRequest, clearRequest);
        }
      }

      let response = await request;
      if (requestSeqRef.current !== requestSeq) return null;

      // Deleting enough rows can remove the requested last page. Preserve the
      // user's current page when possible, but publish only an existing page.
      // Every invalid response lowers the requested positive integer page, so
      // concurrent deletions cannot leave page metadata paired with stale rows.
      let hasValidPageSnapshot = false;
      while (!hasValidPageSnapshot) {
        const responseTotalPages = Math.max(
          1,
          Math.ceil(response.total / CHAT_SESSION_PAGE_SIZE),
        );
        if (resolvedTargetPage <= responseTotalPages) {
          hasValidPageSnapshot = true;
          continue;
        }

        response = normalizeListResponse(
          await listChatSessions(buildListParams(title, responseTotalPages)),
          responseTotalPages,
        );
        if (requestSeqRef.current !== requestSeq) return null;
        resolvedTargetPage = responseTotalPages;
      }

      const pendingDeleteId = deletingSessionIdRef.current;
      const includesPendingDelete = pendingDeleteId !== null
        && response.items.some(session => session.sessionId === pendingDeleteId);
      const nextResponse = includesPendingDelete
        ? {
            ...response,
            items: response.items.filter(session => session.sessionId !== pendingDeleteId),
            total: Math.max(0, response.total - 1),
          }
        : response;

      pageRef.current = nextResponse.page;
      totalRef.current = nextResponse.total;
      sessionsRef.current = nextResponse.items;
      setSessions(nextResponse.items);
      setPage(nextResponse.page);
      setTotal(nextResponse.total);
      return nextResponse;
    } catch (err) {
      if (requestSeqRef.current !== requestSeq) return null;
      setError(getListErrorMessage(err));
      return null;
    } finally {
      if (requestSeqRef.current === requestSeq) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    // StrictMode replays the same effect generation in development. Reuse only that
    // generation's request so a later refreshKey still starts a fresh server read.
    // External invalidation revalidates the visible page. Search transitions own
    // the explicit reset to page one and must not be conflated with refreshes.
    void loadSessions(pageRef.current, committedTitleRef.current, {
      inFlightKey: `effect:${refreshKey ?? 0}`,
    });

    return () => {
      requestSeqRef.current += 1;
    };
  }, [loadSessions, refreshKey]);

  const visible = useMemo(() => sessions ?? [], [sessions]);
  const totalPages = Math.max(1, Math.ceil(total / CHAT_SESSION_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const showPagination = total > CHAT_SESSION_PAGE_SIZE;
  const hasCommittedSearch = committedTitle.length > 0;

  const clearRenameError = useCallback(() => {
    setRenameError(null);
  }, []);

  const refreshCurrentPage = useCallback(() => {
    void loadSessions(safePage, committedTitleRef.current);
  }, [loadSessions, safePage]);

  const submitSearch = useCallback(() => {
    const nextTitle = searchTerm.trim();
    setSearchTerm(nextTitle);
    setCommittedTitle(nextTitle);
    committedTitleRef.current = nextTitle;
    void loadSessions(1, nextTitle);
  }, [loadSessions, searchTerm]);

  const updateSearchTerm = useCallback((value: string) => {
    setSearchTerm(value);

    if (value === '' && committedTitleRef.current) {
      setCommittedTitle('');
      committedTitleRef.current = '';
      void loadSessions(1, '');
    }
  }, [loadSessions]);

  const clearSearch = useCallback(() => {
    setSearchTerm('');
    if (committedTitleRef.current) {
      setCommittedTitle('');
      committedTitleRef.current = '';
      void loadSessions(1, '');
    }
  }, [loadSessions]);

  const goToPage = useCallback((targetPage: number) => {
    void loadSessions(targetPage, committedTitleRef.current);
  }, [loadSessions]);

  const deleteSession = useCallback(async (
    session: ChatSessionSummary,
    deletionType: ChatSessionDeletionType,
  ): Promise<DeleteChatSessionResponse | null> => {
    if (deletingSessionIdRef.current !== null) return null;

    const previousSessions = sessionsRef.current;
    const previousPage = pageRef.current;
    const previousTotal = totalRef.current;
    const nextTotal = Math.max(0, totalRef.current - 1);
    const nextTotalPages = Math.max(1, Math.ceil(nextTotal / CHAT_SESSION_PAGE_SIZE));
    const nextPage = Math.min(pageRef.current, nextTotalPages);

    deletingSessionIdRef.current = session.sessionId;
    setDeletingSessionId(session.sessionId);
    setError(null);
    setRenameError(null);
    requestSeqRef.current += 1;
    setLoading(false);
    totalRef.current = nextTotal;
    pageRef.current = nextPage;
    sessionsRef.current = previousSessions
      ?.filter(item => item.sessionId !== session.sessionId) ?? null;
    setSessions(sessionsRef.current);
    setTotal(nextTotal);
    setPage(nextPage);

    try {
      const response = await deleteChatSession(session.sessionId, deletionType);
      deletingSessionIdRef.current = null;
      return response;
    } catch (err) {
      const deleteError = getDeleteErrorMessage(err);
      deletingSessionIdRef.current = null;
      requestSeqRef.current += 1;
      sessionsRef.current = previousSessions;
      totalRef.current = previousTotal;
      pageRef.current = previousPage;
      setSessions(previousSessions);
      setTotal(previousTotal);
      setPage(previousPage);
      setLoading(false);
      setError(deleteError);
      return null;
    } finally {
      deletingSessionIdRef.current = null;
      setDeletingSessionId(null);
    }
  }, []);

  const renameSession = useCallback(async (
    session: ChatSessionSummary,
    titleInput: string,
  ): Promise<RenameSessionResult> => {
    const title = titleInput.trim();
    if (!title) {
      setRenameError({
        sessionId: session.sessionId,
        message: '제목을 입력해주세요.',
      });
      return { updated: null, skipped: false };
    }
    if (title.length > 200) {
      setRenameError({
        sessionId: session.sessionId,
        message: '제목은 200자 이하로 입력해주세요.',
      });
      return { updated: null, skipped: false };
    }
    if (title === session.title) {
      setRenameError(null);
      return { updated: null, skipped: true };
    }

    setRenamingSessionId(session.sessionId);
    setRenameError(null);

    try {
      const updated = await updateChatSession(session.sessionId, { title });
      setSessions(current => {
        const next = current?.map(item => (
          item.sessionId === session.sessionId ? updated : item
        )) ?? null;
        sessionsRef.current = next;
        return next;
      });
      return { updated, skipped: false };
    } catch (err) {
      setRenameError({
        sessionId: session.sessionId,
        message: getRenameErrorMessage(err),
      });
      return { updated: null, skipped: false };
    } finally {
      setRenamingSessionId(null);
    }
  }, []);

  return {
    sessions,
    visible,
    total,
    error,
    loading,
    page,
    safePage,
    totalPages,
    showPagination,
    hasCommittedSearch,
    searchTerm,
    committedTitle,
    deletingSessionId,
    renamingSessionId,
    renameError,
    clearRenameError,
    refreshCurrentPage,
    submitSearch,
    updateSearchTerm,
    clearSearch,
    goToPage,
    deleteSession,
    renameSession,
  };
}
