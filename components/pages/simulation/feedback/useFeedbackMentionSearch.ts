'use client';

import { useEffect, useState } from 'react';
import { searchFeedbackMentionUsers, type FeedbackMentionUser } from '@/lib/api/feedbackMentions';

/** Debounces candidate lookup and discards stale results after query/form changes. */
export function useFeedbackMentionSearch(formId: string, query: string) {
  const [users, setUsers] = useState<FeedbackMentionUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => {
    const abort = new AbortController();
    let active = true;
    setUsers([]); setError(null);
    const term = query.trim();
    setLoading(!!term);
    if (!term) return;
    const timer = window.setTimeout(() => {
      void searchFeedbackMentionUsers(formId, term, abort.signal).then(items => {
        if (!Array.isArray(items)) throw new Error('사용자 검색 응답이 올바르지 않습니다.');
        if (active) setUsers(items);
      }).catch(failure => { if (active) setError(failure); }).finally(() => { if (active) setLoading(false); });
    }, 250);
    return () => { active = false; window.clearTimeout(timer); abort.abort(); };
  }, [formId, query]);
  return { users, loading, error };
}
