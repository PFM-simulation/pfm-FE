'use client';

import { useEffect, useState } from 'react';

const ISSUE_HISTORY_KEY = '__pfmFeedbackIssueId';

/** Keep the list/detail transition in browser history so Back returns to the list. */
export function useFeedbackIssueNavigation() {
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null);

  useEffect(() => {
    const currentId = window.history.state?.[ISSUE_HISTORY_KEY];
    if (typeof currentId === 'string') setSelectedIssueId(currentId);
    const restoreSelection = (event: PopStateEvent) => {
      const id = event.state?.[ISSUE_HISTORY_KEY];
      setSelectedIssueId(typeof id === 'string' ? id : null);
    };
    window.addEventListener('popstate', restoreSelection);
    return () => window.removeEventListener('popstate', restoreSelection);
  }, []);

  const openIssue = (id: string) => {
    window.history.pushState({ ...window.history.state, [ISSUE_HISTORY_KEY]: id }, '', window.location.href);
    setSelectedIssueId(id);
  };

  const closeIssue = () => {
    if (window.history.state?.[ISSUE_HISTORY_KEY] === selectedIssueId && selectedIssueId) {
      setSelectedIssueId(null);
      window.history.back();
    } else {
      setSelectedIssueId(null);
    }
  };

  return { selectedIssueId, openIssue, closeIssue };
}
