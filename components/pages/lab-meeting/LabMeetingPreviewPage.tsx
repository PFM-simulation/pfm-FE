'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Loader2, Maximize, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { LabMeetingSlidePreview } from './LabMeetingSlidePreview';
import { useLabMeetingPreview } from './useLabMeetingPreview';

/** Standalone presentation UI; the source tab never owns this window's PDF or fullscreen state. */
export function LabMeetingPreviewPage({ fileId }: { fileId: string }) {
  const { t } = useLanguage();
  const preview = useLabMeetingPreview(fileId);
  const stageRef = useRef<HTMLDivElement>(null);
  const headerTimerRef = useRef<number | null>(null);
  const [headerVisible, setHeaderVisible] = useState(true);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const onPreviewError = useCallback(() => setFailedUrl(preview.url), [preview.url]);
  const renderFailed = !!preview.url && preview.url === failedUrl;

  const revealHeader = useCallback(() => {
    setHeaderVisible(true);
    if (headerTimerRef.current) window.clearTimeout(headerTimerRef.current);
    headerTimerRef.current = window.setTimeout(() => {
      if (!(document.activeElement instanceof HTMLElement)
        || !document.activeElement.closest('[data-lab-preview-header]')) setHeaderVisible(false);
    }, 2500);
  }, []);

  useEffect(() => {
    stageRef.current?.focus({ preventScroll: true });
    revealHeader();
    return () => { if (headerTimerRef.current) window.clearTimeout(headerTimerRef.current); };
  }, [fileId, revealHeader]);

  useEffect(() => {
    if (!preview.filename) return;
    const previousTitle = document.title;
    document.title = preview.filename;
    return () => { document.title = previousTitle; };
  }, [preview.filename]);

  const closePreview = () => {
    window.close();
    // A manually opened/bookmarked tab may reject close(); it can still return to the explorer.
    window.setTimeout(() => window.location.replace('/lab-meeting'), 100);
  };

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    else void stageRef.current?.requestFullscreen?.().catch(() => undefined);
  };

  return (
    <section ref={stageRef} tabIndex={-1} aria-label={t('labMeeting.preview')}
      className="relative flex h-[100dvh] w-full flex-col overflow-hidden bg-slate-950 text-white outline-none"
      onPointerMove={event => { if (event.pointerType === 'mouse') revealHeader(); }}
      onPointerDown={event => { if (event.pointerType !== 'mouse') revealHeader(); }}
      onFocusCapture={revealHeader}>
      <header data-lab-preview-header className={`absolute inset-x-0 top-0 z-10 flex min-h-14 min-w-0 items-center gap-2 border-b border-white/10 bg-slate-950/95 py-2 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] pt-[max(0.5rem,env(safe-area-inset-top))] transition-transform duration-200 ${headerVisible ? 'translate-y-0' : '-translate-y-full pointer-events-none'}`}>
        <h1 className="min-w-0 flex-1 truncate text-base font-medium sm:text-lg">{preview.filename ?? t('labMeeting.preview')}</h1>
        {preview.url && !renderFailed && <Button type="button" variant="ghost" size="icon" className="h-11 w-11 shrink-0 text-white hover:bg-white/15 hover:text-white" aria-label={t('labMeeting.fullscreen')} onClick={toggleFullscreen}>
          <Maximize className="h-4 w-4" />
        </Button>}
        <Button type="button" variant="ghost" size="icon" className="h-11 w-11 shrink-0 text-white hover:bg-white/15 hover:text-white" aria-label={t('labMeeting.closePreview')} onClick={closePreview}>
          <X className="h-4 w-4" />
        </Button>
      </header>
      <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden bg-slate-900">
        {preview.loading ? <div role="status" className="flex flex-1 items-center justify-center gap-2 text-sm">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />{t('labMeeting.loadingPreview')}
        </div> : preview.error || preview.unavailable || renderFailed ? <div className="flex flex-1 flex-col items-center justify-center gap-4 p-4 text-center text-sm">
          {preview.error ? <p role="alert" className="text-red-200">{preview.error}</p>
            : <p>{t('labMeeting.previewUnavailable')}</p>}
          {preview.file && <Button type="button" variant="secondary" disabled={preview.downloading}
            onClick={() => void preview.downloadOriginal()}>
            <Download className="mr-2 h-4 w-4" />{t('labMeeting.download')}
          </Button>}
          {preview.downloadError && <p role="alert" className="text-red-200">{preview.downloadError}</p>}
        </div>
          : preview.url ? <LabMeetingSlidePreview pdfUrl={preview.url} onError={onPreviewError} /> : null}
      </div>
    </section>
  );
}
