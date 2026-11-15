'use client';

import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createFeedbackComment, previewFeedbackPptxAttachment, listFeedbackComments, type FeedbackComment } from '@/lib/api/feedbackDiscussion';
import { subscribeAuthSessionChanged } from '@/lib/authSessionEvents';
import type { FeedbackBoardUser } from './feedbackBoardModel';
import { useFeedbackMentionDraft } from './useFeedbackMentionDraft';

/** Keeps private PDF bytes in memory and collects the post's complete comment list. */
export function useFeedbackPptPreview(user: FeedbackBoardUser, formId: string, rowId: string, attachmentId: string) {
  const queryClient = useQueryClient();
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [commentDraft, setCommentDraft] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [commentSubmitError, setCommentSubmitError] = useState<unknown>(null);
  const commentBusy = useRef(false);
  const savedCommentId = useRef<string | null>(null);
  const [commentContentSaved, setCommentContentSaved] = useState(false);
  const mentions = useFeedbackMentionDraft(formId);
  const alive = useRef(true);

  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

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

  const commentScope = ['pfm', 'feedback-board', user.userId, user.role, formId, 'comments', rowId] as const;
  const comments = useQuery({
    queryKey: [...commentScope, 'all'],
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
  const updateCommentDraft = (value: string) => { setCommentDraft(value); setCommentSubmitError(null); };
  const submitComment = async (page: number) => {
    if (commentBusy.current) return;
    const content = commentDraft.trim();
    if (!content || content.length > 5000 || !Number.isSafeInteger(page) || page < 1) {
      setCommentSubmitError(new Error('댓글은 1~5000자로 작성하고 PPT 페이지를 선택해 주세요.'));
      return;
    }
    commentBusy.current = true;
    setSubmittingComment(true);
    setCommentSubmitError(null);
    try {
      if (!savedCommentId.current) {
        const saved = await createFeedbackComment(formId, { content, attachmentIds: [], slideAttachmentId: attachmentId, slidePage: page }, rowId);
        savedCommentId.current = saved.commentId;
        if (alive.current) setCommentContentSaved(true);
        void queryClient.invalidateQueries({ queryKey: commentScope });
      }
      await mentions.save({ rowId, commentId: savedCommentId.current! });
      savedCommentId.current = null;
      if (alive.current) { setCommentDraft(''); setCommentContentSaved(false); mentions.setSelected([]); }
      void queryClient.invalidateQueries({ queryKey: commentScope });
    } catch (error) {
      if (alive.current) setCommentSubmitError(error);
    } finally {
      commentBusy.current = false;
      if (alive.current) setSubmittingComment(false);
    }
  };
  return { pdfUrl, previewError, loading, comments, commentDraft, updateCommentDraft, submittingComment, commentSubmitError, submitComment, mentions, commentContentSaved };
}
