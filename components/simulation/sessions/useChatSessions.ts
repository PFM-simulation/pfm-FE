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
  ) => Promise<DeleteChatSessionResponse | null>;
  renameSession: (
    session: ChatSessionSummary,
    titleInput: string,
  ) => Promise<RenameSessionResult>;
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

  useEffect(() => {
    pageRef.current = page;
  }, [page]);

  useEffect(() => {
    totalRef.current = total;
  }, [total]);

  const loadSessions = useCallback(async (
    targetPage = 1,
    title = '',
  ): Promise<ListChatSessionsResponse | null> => {
    const requestSeq = requestSeqRef.current + 1;
    requestSeqRef.current = requestSeq;
    setLoading(true);
    setError(null);

    try {
      const response = normalizeListResponse(
        await listChatSessions(buildListParams(title, targetPage)),
        targetPage,
      );
      if (requestSeqRef.current !== requestSeq) return null;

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
    void loadSessions(1, committedTitleRef.current);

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

  const reloadAfterRename = useCallback(async () => {
    const currentTotalPages = Math.max(1, Math.ceil(totalRef.current / CHAT_SESSION_PAGE_SIZE));
    const currentSafePage = Math.min(pageRef.current, currentTotalPages);
    const response = await loadSessions(currentSafePage, committedTitleRef.current);

    if (response && response.items.length === 0 && response.total > 0 && currentSafePage > 1) {
      await loadSessions(currentSafePage - 1, committedTitleRef.current);
    }
  }, [loadSessions]);

  const deleteSession = useCallback(async (
    session: ChatSessionSummary,
  ): Promise<DeleteChatSessionResponse | null> => {
    if (deletingSessionIdRef.current !== null) return null;

    const previousPage = pageRef.current;
    const nextTotal = Math.max(0, totalRef.current - 1);
    const nextTotalPages = Math.max(1, Math.ceil(nextTotal / CHAT_SESSION_PAGE_SIZE));
    const nextPage = Math.min(pageRef.current, nextTotalPages);

    deletingSessionIdRef.current = session.sessionId;
    setDeletingSessionId(session.sessionId);
    setError(null);
    setRenameError(null);
    requestSeqRef.current += 1;
    totalRef.current = nextTotal;
    pageRef.current = nextPage;
    setSessions(current => current?.filter(item => item.sessionId !== session.sessionId) ?? null);
    setTotal(nextTotal);
    setPage(nextPage);

    try {
      const response = await deleteChatSession(session.sessionId);
      deletingSessionIdRef.current = null;
      void loadSessions(nextPage, committedTitleRef.current);
      return response;
    } catch (err) {
      const deleteError = getDeleteErrorMessage(err);
      deletingSessionIdRef.current = null;
      await loadSessions(previousPage, committedTitleRef.current);
      setError(deleteError);
      return null;
    } finally {
      deletingSessionIdRef.current = null;
      setDeletingSessionId(null);
    }
  }, [loadSessions]);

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
      await reloadAfterRename();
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
  }, [reloadAfterRename]);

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
