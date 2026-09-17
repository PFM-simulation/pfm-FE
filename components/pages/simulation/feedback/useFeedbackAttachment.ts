'use client';

import { useEffect, useRef, useState } from 'react';
import { getFeedbackAttachment, downloadFeedbackAttachment, type FeedbackAttachment } from '@/lib/api/feedbackDiscussion';
import { subscribeAuthSessionChanged } from '@/lib/authSessionEvents';
import { saveBlobDownload } from '../simulation2/workflowHelpers';

/** Private bytes stay in memory. Selection/auth changes invalidate late reads and object URLs. */
export function useFeedbackAttachment(formId: string, id: string) {
  const [file, setFile] = useState<FeedbackAttachment | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [pending, setPending] = useState(false);
  const generation = useRef(0);
  const downloadBusy = useRef(false);
  useEffect(() => {
    generation.current += 1;
    let active = true;
    let objectUrl: string | null = null;
    const clear = () => { active = false; generation.current += 1; downloadBusy.current = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
    const unsubscribe = subscribeAuthSessionChanged(() => { clear(); setFile(null); setUrl(null); });
    setFile(null); setUrl(null); setError(null); setPending(false);
    void getFeedbackAttachment(formId, id).then(async metadata => {
      if (!active) return;
      setFile(metadata);
      if (!/^image\/(png|jpeg|gif|webp)$/.test(metadata.contentType)) return;
      const result = await downloadFeedbackAttachment(formId, id, metadata.fileName);
      if (!active) return;
      // Restrict preview to native raster types; never embed HTML/SVG or arbitrary remote URLs.
      objectUrl = URL.createObjectURL(new Blob([result.blob], { type: metadata.contentType }));
      setUrl(objectUrl);
    }).catch(failure => { if (active) setError(failure); });
    return () => { clear(); unsubscribe(); };
  }, [formId, id]);
  const download = async () => {
    if (!file || downloadBusy.current) return;
    downloadBusy.current = true;
    const requestGeneration = generation.current;
    setPending(true); setError(null);
    try {
      const result = await downloadFeedbackAttachment(formId, id, file.fileName);
      if (generation.current === requestGeneration) saveBlobDownload(result.blob, result.filename);
    } catch (failure) { if (generation.current === requestGeneration) setError(failure); }
    finally { if (generation.current === requestGeneration) { downloadBusy.current = false; setPending(false); } }
  };
  return { file, url, error, pending, download };
}
