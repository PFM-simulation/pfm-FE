'use client';

import { useCallback, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { buildFeedbackFormQueryKeys, getFeedbackForm, listFeedbackFormRows, deleteFeedbackForm, deleteFeedbackFormRow, type FeedbackForm } from '@/lib/api/feedbackForms';
import { createFeedbackFolder, deleteFeedbackFolder, getFeedbackFolder, listFeedbackFolderForms, listFeedbackFolders, updateFeedbackFolder } from '@/lib/api/feedbackFolders';
import type { FeedbackBoardUser } from './feedbackBoardModel';
import { prepareFeedbackPostForm } from './feedbackPostService';

/** Owns board-scoped reads and serialized mutations. No page treats stale denied data as readable. */
export function useFeedbackBoard(user: FeedbackBoardUser) {
  const queryClient = useQueryClient();
  const [folderId, setFolderId] = useState<string | null>(null);
  const [folderPage, setFolderPage] = useState(1);
  const [formId, setFormId] = useState<string | null>(null);
  const [boardPage, setBoardPage] = useState(1);
  const [postPage, setPostPage] = useState(1);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const busy = useRef(false);
  const scope = ['pfm', 'feedback-board', user.userId, user.role] as const;
  const options = { staleTime: 0, retry: false, refetchOnWindowFocus: true } as const;
  const folders = useQuery({ queryKey: [...scope, 'folders', folderPage], queryFn: () => listFeedbackFolders({ page: folderPage, size: 20 }), ...options });
  const folderDetail = useQuery({ queryKey: [...scope, 'folder', folderId], queryFn: () => getFeedbackFolder(folderId!), enabled: !!folderId, ...options });
  const folder = folderDetail.isError || folderDetail.isRefetchError ? null : folderDetail.data ?? null;
  const boards = useQuery({ queryKey: [...scope, 'folder', folderId, 'boards', boardPage], queryFn: () => listFeedbackFolderForms(folderId!, { page: boardPage, size: 20 }), enabled: !!folder, ...options });
  const detail = useQuery({ queryKey: [...scope, formId, 'detail'], queryFn: () => getFeedbackForm(formId!), enabled: !!formId && !!folder, ...options });
  const form = folder && !detail.isError && !detail.isRefetchError ? detail.data ?? null : null;
  const posts = useQuery({ queryKey: [...scope, formId, 'posts', postPage], queryFn: () => listFeedbackFormRows(formId!, { page: postPage, size: 20 }), enabled: !!form, ...options });

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ['pfm', 'feedback-board', user.userId, user.role] });
    await queryClient.invalidateQueries({ queryKey: buildFeedbackFormQueryKeys.root });
  };
  const selectFolder = useCallback((id: string | null) => {
    if (busy.current) return;
    setFolderId(id); setFormId(null); setBoardPage(1); setPostPage(1); setError(null);
  }, []);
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
  const saveFolder = (name: string, id: string | null): Promise<boolean> => run(async () => {
    const trimmed = name.trim();
    if (!trimmed || trimmed.length > 200) throw new Error('폴더 이름은 1~200자로 입력해 주세요.');
    const saved = id ? await updateFeedbackFolder(id, trimmed) : await createFeedbackFolder(trimmed);
    if (!id) { setFolderId(saved.folderId); setFormId(null); setBoardPage(1); }
  });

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
  return { folderId, folder, folders, folderDetail, folderPage, setFolderPage, selectFolder,
    formId, form, boards, detail, posts, boardPage, setBoardPage, postPage, setPostPage,
    selectBoard, pending, error, run, refresh, preparePostForm, saveFolder,
    deleteFolder: () => run(() => deleteFeedbackFolder(folderId!), () => { setFolderId(null); setFormId(null); setFolderPage(1); }),
    deleteBoard: () => run(() => deleteFeedbackForm(formId!), () => { setFormId(null); setBoardPage(1); }),
    deletePost: (id: string, done: () => void) => run(() => deleteFeedbackFormRow(formId!, id), () => { setPostPage(1); done(); }),
  };
}
