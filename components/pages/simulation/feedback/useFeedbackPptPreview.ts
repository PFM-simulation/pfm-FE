'use client';

import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { previewFeedbackPptxAttachment, listFeedbackComments, type FeedbackComment } from '@/lib/api/feedbackDiscussion';
import { subscribeAuthSessionChanged } from '@/lib/authSessionEvents';
import type { FeedbackBoardUser } from './feedbackBoardModel';

/** Keeps private PDF bytes in memory and collects the post's complete comment list. */
export function useFeedbackPptPreview(user: FeedbackBoardUser, formId: string, rowId: string, attachmentId: string) {
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    const clear = () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      objectUrl = null;
      setPdfUrl(null);
    };
    const unsubscribe = subscribeAuthSessionChanged(clear);
    setLoading(true);
    setPreviewError(null);
    void previewFeedbackPptxAttachment(formId, attachmentId).then(result => {
      if (!active) return;
      if (!result.contentType.toLowerCase().startsWith('application/pdf')) throw new Error('PDF 미리보기 응답이 올바르지 않습니다.');
      objectUrl = URL.createObjectURL(result.blob);
      setPdfUrl(objectUrl);
    }).catch(failure => { if (active) setPreviewError(failure); }).finally(() => { if (active) setLoading(false); });
    return () => { clear(); unsubscribe(); };
  }, [formId, attachmentId]);

  const comments = useQuery({
    queryKey: ['pfm', 'feedback-board', user.userId, user.role, formId, 'comments', rowId, 'all'],
    queryFn: async () => {
      const items: FeedbackComment[] = [];
      let page = 1;
      let total = 0;
      do {
        const response = await listFeedbackComments(formId, page, rowId, 100);
        if (response.items.some(comment => comment.formId !== formId || comment.rowId !== rowId)) {
          throw new Error('댓글 응답의 게시판 또는 게시글이 일치하지 않습니다.');
        }
        items.push(...response.items);
        total = response.total;
        if (!response.items.length) break;
        page += 1;
      } while (items.length < total);
      return items;
    },
    retry: false, staleTime: 0,
  });
  return { pdfUrl, previewError, loading, comments };
}
