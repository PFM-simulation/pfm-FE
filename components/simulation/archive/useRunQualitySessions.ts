'use client';

import { useEffect, useState } from 'react';
import { listChatSessions, type ChatSessionSummary } from '@/lib/api/chatSessions';

/** 선택 UI와 독립적으로 페이지 조회·취소·재시도 및 빈 결과 상태를 관리한다. */
export function useRunQualitySessions(open: boolean, page: number) {
  const [sessions, setSessions] = useState<ChatSessionSummary[]>([]);
  const [error, setError] = useState('');
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setLoading(true); setError('');
    void listChatSessions({ page, size: 50 }, { signal: controller.signal }).then(response => {
      if (controller.signal.aborted) return;
      setSessions(previous => page === 1 ? response.items : [...previous, ...response.items.filter(item => !previous.some(old => old.sessionId === item.sessionId))]);
      setMore(page * response.size < response.total);
    }).catch(cause => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : '세션을 다시 조회해 주세요.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [open, page, retry]);
  return { sessions, error, more, loading, reload: () => setRetry(value => value + 1) };
}
