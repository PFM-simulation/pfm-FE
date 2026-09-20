'use client';

import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { deleteFeedbackComment, listFeedbackComments, type FeedbackComment } from '@/lib/api/feedbackDiscussion';
import type { FeedbackBoardUser } from './feedbackBoardModel';

/** Comment reads, pagination and mutations belong to one account/form/row scope. */
export function useFeedbackComments(user: FeedbackBoardUser, formId: string, rowId: string | null) {
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const busy = useRef(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const scope = ['pfm', 'feedback-board', user.userId, user.role, formId, 'comments', rowId] as const;
  const query = useQuery({ queryKey: [...scope, page], queryFn: async () => {
    const response = await listFeedbackComments(formId, page, rowId);
    if (response.items.some(comment => comment.formId !== formId || comment.rowId !== rowId)) throw new Error('댓글 응답의 게시판 또는 게시글이 일치하지 않습니다.');
    return response;
  }, retry: false, staleTime: 0, refetchOnWindowFocus: true });
  const refresh = () => client.invalidateQueries({ queryKey: scope });
  const remove = async (comment: FeedbackComment) => {
    if (busy.current || comment.authorUserId !== user.userId || comment.formId !== formId || comment.rowId !== rowId) return;
    busy.current = true; setPending(true); setError(null);
    try {
      await deleteFeedbackComment(formId, comment.commentId, rowId);
      if (alive.current) setPage(1);
      await refresh();
    } catch (failure) { if (alive.current) setError(failure); }
    finally { busy.current = false; if (alive.current) setPending(false); }
  };
  return { query, page, setPage, pending, error, refresh, remove };
}
