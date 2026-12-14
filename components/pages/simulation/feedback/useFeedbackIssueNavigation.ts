'use client';

import { useEffect, useState } from 'react';

const FOLDER_HISTORY_KEY = '__pfmExperimentFolderId';
const ISSUE_HISTORY_KEY = '__pfmFeedbackIssueId';

/** 독립 페이지는 방문 기록을 쓰고, 모달은 부모 화면 기록을 바꾸지 않는 로컬 탐색을 쓴다. */
export function useFeedbackIssueNavigation(mode: 'history' | 'local' = 'history') {
  const [folderId, setFolderId] = useState<string | null>(null);
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null);

  useEffect(() => {
    if (mode === 'local') return;
    const currentFolder = window.history.state?.[FOLDER_HISTORY_KEY];
    if (typeof currentFolder === 'string') setFolderId(currentFolder);
    const currentId = window.history.state?.[ISSUE_HISTORY_KEY];
    if (typeof currentId === 'string') setSelectedIssueId(currentId);
    const restoreSelection = (event: PopStateEvent) => {
      const folder = event.state?.[FOLDER_HISTORY_KEY];
      setFolderId(typeof folder === 'string' ? folder : null);
      const id = event.state?.[ISSUE_HISTORY_KEY];
      setSelectedIssueId(typeof id === 'string' ? id : null);
    };
    window.addEventListener('popstate', restoreSelection);
    return () => window.removeEventListener('popstate', restoreSelection);
  }, [mode]);

  const openIssue = (id: string) => {
    if (mode === 'history') window.history.pushState({ ...window.history.state, [ISSUE_HISTORY_KEY]: id }, '', window.location.href);
    setSelectedIssueId(id);
  };

  const closeIssue = () => {
    if (mode === 'history' && window.history.state?.[ISSUE_HISTORY_KEY] === selectedIssueId && selectedIssueId) {
      setSelectedIssueId(null);
      window.history.back();
    } else {
      setSelectedIssueId(null);
    }
  };

  const openFolder = (id: string | null) => {
    if (mode === 'history') window.history.pushState({
      ...window.history.state, [FOLDER_HISTORY_KEY]: id, [ISSUE_HISTORY_KEY]: null,
    }, '', window.location.href);
    setSelectedIssueId(null);
    setFolderId(id);
  };

  return { selectedIssueId, openIssue, closeIssue, folderId, openFolder };
}
