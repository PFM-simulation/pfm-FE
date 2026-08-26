'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

import {
  deleteChatSession,
  listChatSessions,
  type ChatSessionDeletionType,
  type ChatSessionSummary,
  type DeleteChatSessionResponse,
  type ListChatSessionsResponse,
} from '@/lib/api/chatSessions';
import { normalizeApiError } from '@/lib/api/errors';

export const BULK_CHAT_SESSION_PAGE_SIZE = 20;

export interface BulkChatSessionDeleteSuccess {
  session: ChatSessionSummary;
  response: DeleteChatSessionResponse;
}

export interface BulkChatSessionDeleteFailure {
  session: ChatSessionSummary;
  message: string;
}

export interface BulkChatSessionDeleteResult {
  deletionType: ChatSessionDeletionType;
  deleted: BulkChatSessionDeleteSuccess[];
  failed: BulkChatSessionDeleteFailure[];
}

interface UseBulkChatSessionDeletionResult {
  sessions: ChatSessionSummary[] | null;
  total: number;
  page: number;
  requestedPage: number;
  totalPages: number;
  loading: boolean;
  loadError: string | null;
  isDeleting: boolean;
  deletingSessionId: string | null;
  completedDeleteCount: number;
  totalDeleteCount: number;
  loadPage: (targetPage: number) => Promise<ListChatSessionsResponse | null>;
  deleteSessions: (
    targets: readonly ChatSessionSummary[],
    deletionType: ChatSessionDeletionType,
  ) => Promise<BulkChatSessionDeleteResult>;
  reset: () => void;
}

const EMPTY_DELETE_RESULT: BulkChatSessionDeleteResult = {
  deletionType: 'soft',
  deleted: [],
  failed: [],
};

/**
 * 다중 삭제 모달의 독립 목록과 순차 삭제 lifecycle을 소유한다.
 * 서버에 bulk 계약이 없으므로 단건 DELETE를 자동 재시도 없이 한 번씩 호출한다.
 */
export function useBulkChatSessionDeletion(): UseBulkChatSessionDeletionResult {
  const [sessions, setSessions] = useState<ChatSessionSummary[] | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [requestedPage, setRequestedPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deletingSessionId, setDeletingSessionId] = useState<string | null>(null);
  const [completedDeleteCount, setCompletedDeleteCount] = useState(0);
  const [totalDeleteCount, setTotalDeleteCount] = useState(0);

  const mountedRef = useRef(true);
  const requestSequenceRef = useRef(0);
  const listRequestControllerRef = useRef<AbortController | null>(null);
  const deleteLockRef = useRef(false);
  const pageRef = useRef(1);
  const totalRef = useRef(0);

  const totalPages = Math.max(
    1,
    Math.ceil(total / BULK_CHAT_SESSION_PAGE_SIZE),
  );

  const loadPage = useCallback(async (
    targetPage: number,
  ): Promise<ListChatSessionsResponse | null> => {
    const normalizedPage = Math.max(1, Math.trunc(targetPage));
    const requestSequence = requestSequenceRef.current + 1;
    requestSequenceRef.current = requestSequence;
    listRequestControllerRef.current?.abort();

    const controller = new AbortController();
    listRequestControllerRef.current = controller;
    if (mountedRef.current) {
      setRequestedPage(normalizedPage);
      setLoading(true);
      setLoadError(null);
    }

    try {
      let resolvedPage = normalizedPage;
      let response: ListChatSessionsResponse | null = null;

      // 다른 화면에서 세션이 삭제되면 요청한 마지막 페이지가 사라질 수 있다.
      // Invalid 응답마다 page가 1 이상인 더 작은 정수로 내려가므로 반복은
      // 유한하며, page와 items가 같은 조회에서 확정된 경우에만 공개한다.
      let hasValidPageSnapshot = false;
      while (!hasValidPageSnapshot) {
        if (mountedRef.current) setRequestedPage(resolvedPage);
        response = await listChatSessions({
          page: resolvedPage,
          size: BULK_CHAT_SESSION_PAGE_SIZE,
        }, { signal: controller.signal });
        if (
          controller.signal.aborted
          || requestSequenceRef.current !== requestSequence
          || !mountedRef.current
        ) return null;

        const responseTotalPages = Math.max(
          1,
          Math.ceil(response.total / BULK_CHAT_SESSION_PAGE_SIZE),
        );
        if (resolvedPage <= responseTotalPages) {
          hasValidPageSnapshot = true;
        } else {
          resolvedPage = responseTotalPages;
        }
      }

      if (!response) return null;
      const responseTotal = response.total;
      const responseTotalPages = Math.max(
        1,
        Math.ceil(responseTotal / BULK_CHAT_SESSION_PAGE_SIZE),
      );
      const responsePage = Math.max(
        1,
        Math.min(response.page, responseTotalPages),
      );
      const normalizedResponse = {
        ...response,
        page: responsePage,
      };
      pageRef.current = responsePage;
      totalRef.current = responseTotal;
      setSessions(normalizedResponse.items);
      setPage(responsePage);
      setTotal(responseTotal);
      return normalizedResponse;
    } catch (error) {
      if (
        controller.signal.aborted
        || requestSequenceRef.current !== requestSequence
        || !mountedRef.current
      ) return null;

      setLoadError(normalizeApiError(error).userMessage);
      return null;
    } finally {
      if (
        requestSequenceRef.current === requestSequence
        && mountedRef.current
      ) {
        setLoading(false);
      }
    }
  }, []);

  const deleteSessions = useCallback(async (
    targets: readonly ChatSessionSummary[],
    deletionType: ChatSessionDeletionType,
  ): Promise<BulkChatSessionDeleteResult> => {
    if (deleteLockRef.current || targets.length === 0) {
      return {
        ...EMPTY_DELETE_RESULT,
        deletionType,
      };
    }

    deleteLockRef.current = true;
    if (mountedRef.current) {
      setIsDeleting(true);
      setCompletedDeleteCount(0);
      setTotalDeleteCount(targets.length);
      setLoadError(null);
    }

    const deleted: BulkChatSessionDeleteSuccess[] = [];
    const failed: BulkChatSessionDeleteFailure[] = [];

    try {
      for (let index = 0; index < targets.length; index += 1) {
        const session = targets[index];
        if (mountedRef.current) setDeletingSessionId(session.sessionId);

        try {
          const response = await deleteChatSession(
            session.sessionId,
            deletionType,
          );
          deleted.push({ session, response });
        } catch (error) {
          failed.push({
            session,
            message: normalizeApiError(error).userMessage,
          });
        }

        if (mountedRef.current) setCompletedDeleteCount(index + 1);
      }

      if (mountedRef.current) {
        const nextTotal = Math.max(0, totalRef.current - deleted.length);
        const nextTotalPages = Math.max(
          1,
          Math.ceil(nextTotal / BULK_CHAT_SESSION_PAGE_SIZE),
        );
        const nextPage = Math.min(pageRef.current, nextTotalPages);

        totalRef.current = nextTotal;
        pageRef.current = nextPage;
        if (deleted.length > 0) setSessions(null);
        setTotal(nextTotal);
        setPage(nextPage);
        await loadPage(nextPage);
      }

      return { deletionType, deleted, failed };
    } finally {
      deleteLockRef.current = false;
      if (mountedRef.current) {
        setIsDeleting(false);
        setDeletingSessionId(null);
      }
    }
  }, [loadPage]);

  const reset = useCallback(() => {
    requestSequenceRef.current += 1;
    listRequestControllerRef.current?.abort();
    listRequestControllerRef.current = null;
    setSessions(null);
    setTotal(0);
    setPage(1);
    setRequestedPage(1);
    setLoading(false);
    setLoadError(null);
    setDeletingSessionId(null);
    setCompletedDeleteCount(0);
    setTotalDeleteCount(0);
    pageRef.current = 1;
    totalRef.current = 0;
  }, []);

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
      requestSequenceRef.current += 1;
      listRequestControllerRef.current?.abort();
    };
  }, []);

  return {
    sessions,
    total,
    page,
    requestedPage,
    totalPages,
    loading,
    loadError,
    isDeleting,
    deletingSessionId,
    completedDeleteCount,
    totalDeleteCount,
    loadPage,
    deleteSessions,
    reset,
  };
}
