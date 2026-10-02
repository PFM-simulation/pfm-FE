'use client';

import { useCallback, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { buildFeedbackFormQueryKeys, getFeedbackForm, listFeedbackForms, listFeedbackFormRows, deleteFeedbackForm, deleteFeedbackFormRow, type FeedbackForm } from '@/lib/api/feedbackForms';
import type { FeedbackBoardUser } from './feedbackBoardModel';
import { prepareFeedbackPostForm } from './feedbackPostService';

/** Owns board-scoped reads and serialized mutations. No page treats stale denied data as readable. */
export function useFeedbackBoard(user: FeedbackBoardUser) {
  const queryClient = useQueryClient();
  const [formId, setFormId] = useState<string | null>(null);
  const [boardPage, setBoardPage] = useState(1);
  const [postPage, setPostPage] = useState(1);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const busy = useRef(false);
  const scope = ['pfm', 'feedback-board', user.userId, user.role] as const;
  const options = { staleTime: 0, retry: false, refetchOnWindowFocus: true } as const;
  const boards = useQuery({ queryKey: [...scope, 'boards', boardPage], queryFn: () => listFeedbackForms({ page: boardPage, size: 20 }), ...options });
  const detail = useQuery({ queryKey: [...scope, formId, 'detail'], queryFn: () => getFeedbackForm(formId!), enabled: !!formId, ...options });
  const form = detail.isError ? null : detail.data ?? null;
  const posts = useQuery({ queryKey: [...scope, formId, 'posts', postPage], queryFn: () => listFeedbackFormRows(formId!, { page: postPage, size: 20 }), enabled: !!form, ...options });

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ['pfm', 'feedback-board', user.userId, user.role] });
    await queryClient.invalidateQueries({ queryKey: buildFeedbackFormQueryKeys.root });
  };
  const selectBoard = useCallback((id: string | null) => {
    if (busy.current) return;
    setFormId(id); setPostPage(1); setError(null);
  }, []);

  const run = async (action: () => Promise<unknown>, onSuccess?: () => void): Promise<boolean> => {
    if (busy.current) return false;
    busy.current = true; setPending(true); setError(null);
    try {
      await action();
      onSuccess?.();
      await refresh();
      return true;
    } catch (failure) {
      setError(failure);
      return false;
    } finally { busy.current = false; setPending(false); }
  };

  /** A write intent prepares missing standard columns using the existing upstream column contract. */
  const preparePostForm = async (): Promise<FeedbackForm | null> => {
    if (busy.current || !formId) return null;
    busy.current = true; setPending(true); setError(null);
    try {
      const current = await prepareFeedbackPostForm(formId);
      queryClient.setQueryData([...scope, formId, 'detail'], current);
      return current;
    } catch (failure) {
      setError(failure);
      await refresh();
      return null;
    } finally { busy.current = false; setPending(false); }
  };
  return { formId, form, boards, detail, posts, boardPage, setBoardPage, postPage, setPostPage,
    selectBoard, pending, error, run, refresh, preparePostForm,
    deleteBoard: () => run(() => deleteFeedbackForm(formId!), () => { setFormId(null); setBoardPage(1); }),
    deletePost: (id: string, done: () => void) => run(() => deleteFeedbackFormRow(formId!, id), () => { setPostPage(1); done(); }),
  };
}
