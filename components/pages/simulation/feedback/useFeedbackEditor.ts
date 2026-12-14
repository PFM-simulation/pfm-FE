'use client';

import { useRef, useState } from 'react';
import { createFeedbackFormRow, updateFeedbackFormRow, updateFeedbackFormRowStatus, getFeedbackForm, listAllFeedbackFormRows, type FeedbackForm, type FeedbackFormRow } from '@/lib/api/feedbackForms';
import { createFeedbackComment, updateFeedbackComment, type FeedbackComment } from '@/lib/api/feedbackDiscussion';
import { validateBoardValues } from './feedbackBoardModel';
import { useFeedbackAttachmentDraft } from './useFeedbackAttachmentDraft';
import { useFeedbackMentionDraft } from './useFeedbackMentionDraft';
import type { FeedbackMentionTarget } from '@/lib/api/feedbackMentions';

export type FeedbackEditorTarget = { kind: 'post'; row?: FeedbackFormRow; upload?: boolean } | { kind: 'comment'; rowId?: string | null; comment?: FeedbackComment; slide?: { attachmentId: string; page: number } };

/** A modal owns a draft until save or explicit cancel; reads/refetches never overwrite edits. */
export function useFeedbackEditor(form: FeedbackForm, target: FeedbackEditorTarget, onSaved: () => void, onClose: () => void) {
  const [values, setValues] = useState<Record<string, string>>(target.kind === 'post' ? target.row?.values ?? {} : {});
  const [isUrgent, setIsUrgent] = useState(false);
  const [isPostCreated, setIsPostCreated] = useState(false);
  const [isContentSaved, setIsContentSaved] = useState(false);
  const [isNotificationPending, setIsNotificationPending] = useState(false);
  const [content, setContent] = useState(target.kind === 'comment' ? target.comment?.content ?? '' : '');
  const [attachmentIds, setAttachmentIds] = useState(target.kind === 'comment' ? target.comment?.attachmentIds ?? [] : []);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const busy = useRef(false);
  const draftImportBusy = useRef(false);
  const [draftImportPending, setDraftImportPending] = useState(false);
  const createdRowId = useRef<string | null>(null);
  const savedTarget = useRef<FeedbackMentionTarget | null>(null);
  const attachments = useFeedbackAttachmentDraft(form.formId);
  const initialMentionTarget = target.kind === 'post'
    ? target.row ? { rowId: target.row.rowId } : undefined
    : target.comment && target.rowId && target.comment.rowId === target.rowId && target.comment.formId === form.formId
      ? { rowId: target.rowId, commentId: target.comment.commentId } : undefined;
  const mentions = useFeedbackMentionDraft(form.formId, initialMentionTarget);
  const beginDraftImport = () => {
    if (busy.current || draftImportBusy.current || attachments.pending) return false;
    draftImportBusy.current = true; setDraftImportPending(true); return true;
  };
  const endDraftImport = () => { draftImportBusy.current = false; setDraftImportPending(false); };
  const save = async () => {
    if (busy.current || draftImportBusy.current || attachments.pending) return;
    busy.current = true; setPending(true); setError(null);
    try {
      if (mentions.loading || mentions.loadError) throw new Error('태그 목록을 확인한 뒤 다시 저장해 주세요.');
      if (!savedTarget.current) {
        if (target.kind === 'post') {
          if (!createdRowId.current) {
            const currentForm = await getFeedbackForm(form.formId);
            const schema = (board: FeedbackForm) => JSON.stringify(board.columns.map(column => [column.columnId, column.dataType, column.isRequired]).sort());
            if (schema(currentForm) !== schema(form)) throw new Error('게시판 입력 항목이 변경되었습니다. 작성 내용을 복사한 뒤 다시 열어 주세요.');
            if (target.row) {
              const current = (await listAllFeedbackFormRows(form.formId)).find(row => row.rowId === target.row?.rowId);
              if (!current || current.updatedAt !== target.row.updatedAt || JSON.stringify(current.values) !== JSON.stringify(target.row.values)) {
                throw new Error('이 게시글이 다른 화면에서 변경되거나 삭제되었습니다. 작성 내용을 복사한 뒤 다시 열어 주세요.');
              }
            }
            const body = { values: validateBoardValues(currentForm, values, !target.row) };
            if (target.row) {
              await updateFeedbackFormRow(form.formId, target.row.rowId, body);
              savedTarget.current = { rowId: target.row.rowId };
            }
            else {
              const createdRow = await createFeedbackFormRow(form.formId, body);
              createdRowId.current = createdRow.rowId;
              setIsPostCreated(true);
              attachments.commit();
              savedTarget.current = { rowId: createdRow.rowId };
            }
          }
        } else {
          if (!content.trim() || content.trim().length > 5000) throw new Error('댓글은 1~5000자로 작성해 주세요.');
          const slide = target.slide ?? (target.comment?.slideAttachmentId && target.comment.slidePage
            ? { attachmentId: target.comment.slideAttachmentId, page: target.comment.slidePage } : null);
          const body = { content: content.trim(), attachmentIds,
            ...(slide ? { slideAttachmentId: slide.attachmentId, slidePage: slide.page } : {}) };
          const rowId = target.rowId ?? null;
          if (target.comment && (target.comment.formId !== form.formId || target.comment.rowId !== rowId)) throw new Error('댓글의 게시판 또는 게시글이 일치하지 않습니다.');
          const saved = target.comment
            ? await updateFeedbackComment(form.formId, target.comment.commentId, body, rowId)
            : await createFeedbackComment(form.formId, body, rowId);
          if (rowId) savedTarget.current = { rowId, commentId: target.comment?.commentId ?? saved.commentId };
        }
        attachments.commit();
        setIsContentSaved(true);
      }
      if (savedTarget.current) {
        setIsNotificationPending(true);
        await mentions.save(savedTarget.current);
        setIsNotificationPending(false);
      }
      if (isUrgent && createdRowId.current) {
        try { await updateFeedbackFormRowStatus(form.formId, createdRowId.current, 'emergency_error'); }
        catch { throw new Error('글은 등록됐지만 긴급 표시를 저장하지 못했습니다. 긴급 표시 재시도를 눌러 주세요.'); }
      }
      onSaved();
    } catch (failure) { setError(failure); }
    finally { busy.current = false; setPending(false); }
  };
  const close = async () => {
    if (busy.current || draftImportBusy.current || attachments.pending || !await attachments.cancel()) return;
    if (savedTarget.current) onSaved();
    else onClose();
  };
  return { values, setValues, isUrgent, setIsUrgent, isPostCreated, isContentSaved, isNotificationPending, mentions, content, setContent, attachmentIds, setAttachmentIds, attachments,
    pending: pending || attachments.pending || draftImportPending, beginDraftImport, endDraftImport,
    error: error ?? attachments.error, save, close };
}
