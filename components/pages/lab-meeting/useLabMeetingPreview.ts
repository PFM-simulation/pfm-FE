'use client';

import { useEffect, useState } from 'react';
import { useAuthSession } from '@/components/providers/AuthSessionProvider';
import { previewLabMeetingFile } from '@/lib/api/labMeetings';

interface PreviewState {
  sourceKey: string;
  url: string | null;
  filename: string | null;
  error: string | null;
  loading: boolean;
}

/** Each presentation window owns its authenticated PDF and discards late responses on exit. */
export function useLabMeetingPreview(fileId: string): Omit<PreviewState, 'sourceKey'> {
  const { user } = useAuthSession();
  const sourceKey = JSON.stringify([user?.userId, fileId]);
  const [state, setState] = useState<PreviewState | null>(null);

  useEffect(() => {
    if (!user?.userId) return;
    let current = true;
    let objectUrl: string | null = null;
    setState({ sourceKey, url: null, filename: null, error: null, loading: true });
    void previewLabMeetingFile({ fileId, fileName: 'slides.pdf' }).then(download => {
      if (!current) return;
      if (!download.contentType.toLowerCase().startsWith('application/pdf')) {
        throw new Error('PDF 미리보기 응답이 올바르지 않습니다.');
      }
      objectUrl = URL.createObjectURL(download.blob);
      setState({ sourceKey, url: objectUrl, filename: download.filename, error: null, loading: false });
    }).catch((cause: unknown) => {
      if (current) setState({ sourceKey, url: null, filename: null,
        error: cause instanceof Error ? cause.message : 'PDF 미리보기를 불러오지 못했습니다.', loading: false });
    });
    return () => {
      current = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [fileId, sourceKey, user?.userId]);

  return state?.sourceKey === sourceKey ? state : { url: null, filename: null, error: null, loading: true };
}
