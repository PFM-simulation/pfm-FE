'use client';

import { useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { buildFeedbackFormQueryKeys, getFeedbackForm, createFeedbackForm, listAllFeedbackForms, deleteFeedbackFormRow, updateFeedbackFormRowStatus, type FeedbackBoardKind, type FeedbackForm, type FeedbackIssueStatus } from '@/lib/api/feedbackForms';
import type { FeedbackBoardUser } from './feedbackBoardModel';
import { listUnifiedFeedbackIssues } from './feedbackIssueService';
import { experimentFolderBody, experimentFolders, isExperimentFolder } from './experimentFolders';
import { prepareFeedbackPostForm } from './feedbackPostService';

const ISSUE_PAGE_SIZE = 20;

/** 기존 게시판의 소유권을 유지하면서 모든 글을 하나의 목록으로 표시한다. */
export function useFeedbackBoard(user: FeedbackBoardUser, issueStatus: 'open' | 'closed' = 'open', boardKind: FeedbackBoardKind = 'feedback', folderId: string | null = null) {
  const boardName = boardKind === 'experiment' ? '실험 게시판' : '연구 피드백';
  const queryClient = useQueryClient();
  const [postPage, setPostPage] = useState(1);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const busy = useRef(false);
  const scope = ['pfm', 'feedback-board', user.userId, user.role, boardKind] as const;
  const options = { staleTime: 0, retry: false, refetchOnWindowFocus: true } as const;
  const boards = useQuery({ queryKey: [...scope, 'boards'], queryFn: () => listAllFeedbackForms(boardKind), ...options });
  const tree = useMemo(() => experimentFolders(boards.data ?? []), [boards.data]);
  const folder = boardKind === 'experiment' && folderId ? tree.byId.get(folderId) : undefined;
  const activeBoards = boardKind !== 'experiment' ? boards.data
    : folder ? [folder] : boards.data?.filter(board => !isExperimentFolder(board));
  const issues = useQuery({
    queryKey: [...scope, 'issues', activeBoards?.map(board => board.formId)],
    queryFn: () => listUnifiedFeedbackIssues(activeBoards ?? []),
    enabled: !!boards.data && !boards.isError && !boards.isRefetchError,
    ...options,
  });
  const allIssues = boards.isError || boards.isRefetchError || issues.isError || issues.isRefetchError ? [] : issues.data ?? [];
  const openCount = allIssues.filter(issue => issue.row.status !== 'closed').length;
  const closedCount = allIssues.length - openCount;
  const filteredIssues = boardKind === 'experiment' ? allIssues : allIssues.filter(issue => issueStatus === 'open' ? issue.row.status !== 'closed' : issue.row.status === 'closed');
  const total = filteredIssues.length;
  const visibleIssues = filteredIssues.slice((postPage - 1) * ISSUE_PAGE_SIZE, postPage * ISSUE_PAGE_SIZE);

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: scope });
    await queryClient.invalidateQueries({ queryKey: buildFeedbackFormQueryKeys.root });
  };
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
  const createFolder = async (name: string) => {
    const parentId = folder?.formId ?? null;
    const forms = await listAllFeedbackForms('experiment');
    const created = await createFeedbackForm(experimentFolderBody(forms, parentId, name));
    if (!isExperimentFolder(created)) throw new Error('실험 폴더를 확인할 수 없습니다. 목록을 새로고침해 주세요.');
    await queryClient.cancelQueries({ queryKey: [...scope, 'boards'] });
    queryClient.setQueryData([...scope, 'boards'], [...forms, created]);
    return created.formId;
  };
  const preparePostForm = async (formId?: string): Promise<FeedbackForm | null> => {
    if (busy.current) return null;
    busy.current = true; setPending(true); setError(null);
    try {
      let targetId = formId ?? folder?.formId;
      if (!targetId) {
        const currentBoards = await listAllFeedbackForms(boardKind);
        let board = currentBoards.find(candidate => candidate.name === boardName && !isExperimentFolder(candidate));
        if (!board) {
          board = await createFeedbackForm({
            name: boardName,
            description: boardKind === 'experiment' ? '실험 기록과 의견을 공유합니다.' : '연구 이슈와 개선 의견',
            ...(boardKind === 'experiment' ? { boardKind } : {}),
            allowedRoles: boardKind === 'experiment' ? ['USER', 'ADMIN', 'KMU_CMSL'] : ['ADMIN', 'KMU_CMSL'],
          });
        }
        targetId = board.formId;
      }
      return boardKind === 'experiment' ? await getFeedbackForm(targetId) : await prepareFeedbackPostForm(targetId);
    } catch (failure) {
      setError(failure);
      return null;
    } finally { busy.current = false; setPending(false); }
  };
  return {
    boards, issues, tree, folder, total, openCount, closedCount, visibleIssues, postPage, setPostPage,
    pending, error, run, refresh, preparePostForm, createFolder,
    setStatus: (formId: string, rowId: string, status: FeedbackIssueStatus, done?: () => void) =>
      boardKind === 'experiment' ? Promise.resolve(false) : run(() => updateFeedbackFormRowStatus(formId, rowId, status), () => { setPostPage(1); done?.(); }),
    deletePost: (formId: string, rowId: string, done: () => void) =>
      run(() => deleteFeedbackFormRow(formId, rowId), () => { setPostPage(1); done(); }),
  };
}
