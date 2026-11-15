'use client';

import { useEffect, useState } from 'react';
import { listFeedbackMentions, type FeedbackMention } from '@/lib/api/feedbackMentions';

/** Read-only tags follow the same form/post/comment scope as their surrounding content. */
export function FeedbackMentionTags({ formId, rowId, commentId, revision }: { formId: string; rowId: string; commentId?: string; revision?: string }) {
  const [items, setItems] = useState<FeedbackMention[]>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    setItems([]); setFailed(false);
    void listFeedbackMentions(formId, { rowId, commentId }).then(response => {
      if (!Array.isArray(response)) throw new Error('Invalid mention response');
      if (active) setItems(response);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [formId, rowId, commentId, revision]);
  if (failed) return <p className="text-xs text-slate-500">태그를 불러오지 못했습니다. 다시 열어 주세요.</p>;
  if (!items.length) return null;
  return <ul aria-label="태그한 사용자" className="flex flex-wrap gap-2">{items.map(user => <li key={user.userId} className="max-w-full break-all rounded-md bg-blue-50 px-2 py-1 text-xs text-blue-900" title={user.loginId}>@{user.displayName}</li>)}</ul>;
}
