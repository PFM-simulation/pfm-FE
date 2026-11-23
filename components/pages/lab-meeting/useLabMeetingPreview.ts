'use client';

import { useEffect, useRef, useState } from 'react';
import { useAuthSession } from '@/components/providers/AuthSessionProvider';
import { canPreviewLabMeetingFile, downloadLabMeetingFile, getLabMeetingFile, previewLabMeetingFile, type LabMeetingFile } from '@/lib/api/labMeetings';
import { ApiError } from '@/lib/apiClient';

interface PreviewState {
  sourceKey: string;
  url: string | null;
  filename: string | null;
  error: string | null;
  loading: boolean;
  file: LabMeetingFile | null;
  unavailable: boolean;
}

/** Each presentation window owns its authenticated PDF and discards late responses on exit. */
export function useLabMeetingPreview(fileId: string) {
  const { user } = useAuthSession();
  const sourceKey = JSON.stringify([user?.userId, fileId]);
  const [state, setState] = useState<PreviewState | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const activeRequest = useRef<object | null>(null);

  useEffect(() => {
    if (!user?.userId) return;
    let current = true;
    let objectUrl: string | null = null;
    let file: LabMeetingFile | null = null;
    const request = {};
    activeRequest.current = request;
    setDownloading(false);
    setDownloadError(null);
    setState({ sourceKey, url: null, filename: null, error: null, loading: true, file: null, unavailable: false });
    void (async () => {
      file = await getLabMeetingFile(fileId);
      if (!current) return;
      if (!canPreviewLabMeetingFile(file)) {
        setState({ sourceKey, file, filename: file.fileName, url: null, error: null, loading: false, unavailable: true });
        return;
      }
      const download = await previewLabMeetingFile(file);
      if (!current) return;
      if (download.contentType.split(';')[0].trim().toLowerCase() !== 'application/pdf') {
        throw new Error('PDF 미리보기 응답이 올바르지 않습니다.');
      }
      objectUrl = URL.createObjectURL(download.blob);
      setState({ sourceKey, file, url: objectUrl, filename: file.fileName, error: null, loading: false, unavailable: false });
    })().catch((cause: unknown) => {
      const unavailable = cause instanceof ApiError && cause.code === 'PREVIEW_UNAVAILABLE';
      const inaccessible = cause instanceof ApiError && [401, 403, 404].includes(cause.status);
      if (current) setState({ sourceKey, url: null, filename: file?.fileName ?? null,
        file: inaccessible ? null : file, unavailable,
        error: unavailable ? null : cause instanceof Error ? cause.message : 'PDF 미리보기를 불러오지 못했습니다.', loading: false });
    });
    return () => {
      current = false;
      if (activeRequest.current === request) activeRequest.current = null;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [fileId, sourceKey, user?.userId]);

  const visible = state?.sourceKey === sourceKey ? state : {
    url: null, filename: null, error: null, loading: true, file: null, unavailable: false,
  };
  const downloadOriginal = async () => {
    if (!visible.file || downloading) return;
    const request = activeRequest.current;
    setDownloading(true);
    setDownloadError(null);
    try {
      const download = await downloadLabMeetingFile(visible.file);
      if (!request || activeRequest.current !== request) return;
      const url = URL.createObjectURL(download.blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = download.filename;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (cause) {
      if (activeRequest.current === request) setDownloadError(cause instanceof Error ? cause.message : '파일을 다운로드하지 못했습니다.');
    } finally {
      if (activeRequest.current === request) setDownloading(false);
    }
  };
  return { ...visible, downloading, downloadError, downloadOriginal };
}
