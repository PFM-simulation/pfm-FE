'use client';

import { useEffect, useState } from 'react';
import { listFeedbackMentions, replaceFeedbackMentions, type FeedbackMentionTarget, type FeedbackMentionUser } from '@/lib/api/feedbackMentions';

/** Keeps tags in the editor draft and retries notification writes without resaving content. */
export function useFeedbackMentionDraft(formId: string, initialTarget?: FeedbackMentionTarget) {
  const [selected, setSelected] = useState<FeedbackMentionUser[]>([]);
  const [hasStoredMentions, setHasStoredMentions] = useState(false);
  const [loading, setLoading] = useState(!!initialTarget);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [revision, setRevision] = useState(0);
  const rowId = initialTarget?.rowId;
  const commentId = initialTarget?.commentId;
  useEffect(() => {
    let active = true;
    if (!rowId) return;
    setLoading(true); setLoadError(null);
    void listFeedbackMentions(formId, { rowId, commentId }).then(items => {
      if (!Array.isArray(items)) throw new Error('태그 목록을 불러오지 못했습니다.');
      if (active) { setSelected(items); setHasStoredMentions(items.length > 0); }
    }).catch(error => { if (active) setLoadError(error); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [formId, rowId, commentId, revision]);

  const save = async (target: FeedbackMentionTarget) => {
    if (loading || loadError) throw new Error('태그 목록을 확인한 뒤 다시 저장해 주세요.');
    if (!selected.length && !hasStoredMentions) return;
    // A lost response may still have persisted tags; an empty retry must clear them explicitly.
    setHasStoredMentions(true);
    const items = await replaceFeedbackMentions(formId, target, selected.map(user => user.userId));
    setHasStoredMentions(items.length > 0);
    if (items.some(item => item.notificationStatus !== 'sent')) {
      throw new Error('내용과 태그는 저장됐지만 일부 이메일 알림이 완료되지 않았습니다. 알림 재시도를 눌러 주세요.');
    }
  };
  return { selected, setSelected, loading, loadError, retryLoad: () => setRevision(value => value + 1), save };
}
