'use client';

import { useEffect, useRef, useState } from 'react';
import { deleteFeedbackAttachment, uploadFeedbackAttachment, FEEDBACK_ATTACHMENT_LIMIT, type FeedbackAttachment } from '@/lib/api/feedbackDiscussion';

/** Tracks only this editor's new uploads. Cancel removes unlinked files; successful saves retain them. */
export function useFeedbackAttachmentDraft(formId: string) {
  const owned = useRef(new Map<string, FeedbackAttachment>());
  const alive = useRef(true);
  const busyRef = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => {
    alive.current = true;
    const files = owned.current;
    return () => {
      alive.current = false;
      for (const id of files.keys()) void deleteFeedbackAttachment(formId, id).catch(() => {});
    };
  }, [formId]);

  const upload = async (files: FileList | File[], currentCount: number): Promise<string[]> => {
    if (busyRef.current) return [];
    if (files.length + currentCount > FEEDBACK_ATTACHMENT_LIMIT) { setError(new Error('첨부파일은 항목당 최대 10개입니다.')); return []; }
    busyRef.current = true; setPending(true); setError(null);
    const added: string[] = [];
    try {
      for (const file of Array.from(files)) {
        const uploaded = await uploadFeedbackAttachment(formId, file);
        if (!alive.current) { await deleteFeedbackAttachment(formId, uploaded.attachmentId); break; }
        owned.current.set(uploaded.attachmentId, uploaded);
        added.push(uploaded.attachmentId);
      }
    } catch (failure) { if (alive.current) setError(failure); }
    finally { busyRef.current = false; if (alive.current) setPending(false); }
    return added;
  };
  const remove = async (id: string): Promise<boolean> => {
    if (busyRef.current) return false;
    busyRef.current = true; setPending(true); setError(null);
    try {
      if (owned.current.has(id)) { await deleteFeedbackAttachment(formId, id); owned.current.delete(id); }
      return true;
    } catch (failure) { setError(failure); return false; }
    finally { busyRef.current = false; setPending(false); }
  };
  const cancel = async (): Promise<boolean> => {
    if (busyRef.current) return false;
    for (const id of Array.from(owned.current.keys())) if (!await remove(id)) return false;
    return true;
  };
  return { pending, error, upload, remove, cancel, commit: () => owned.current.clear() };
}
