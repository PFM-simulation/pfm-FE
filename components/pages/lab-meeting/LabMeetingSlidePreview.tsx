'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import type { PDFDocumentLoadingTask, PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import { useLanguage } from '@/components/providers/LanguageProvider';

type StageSize = { width: number; height: number };

/** Shows one authenticated PDF preview page at a time, fitted to the available presentation stage. */
export function LabMeetingSlidePreview({ pdfUrl, page, onPageChange, onPageCount, onError, showPageShadow = true }: {
  pdfUrl: string; page?: number; onPageChange?: (page: number) => void; onPageCount?: (count: number) => void; onError?: () => void; showPageShadow?: boolean;
}) {
  const { t } = useLanguage();
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const [stageSize, setStageSize] = useState<StageSize>({ width: 0, height: 0 });
  const [pdfDocument, setPdfDocument] = useState<PDFDocumentProxy | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const currentPage = page ?? pageNumber;
  const changePage = useCallback((next: number) => { if (onPageChange) onPageChange(next); else setPageNumber(next); }, [onPageChange]);
  const [loadingDocument, setLoadingDocument] = useState(true);
  const [renderingPage, setRenderingPage] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const observer = new ResizeObserver(([entry]) => {
      setStageSize({
        width: Math.floor(entry.contentRect.width),
        height: Math.floor(entry.contentRect.height),
      });
    });
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let active = true;
    let loadingTask: PDFDocumentLoadingTask | null = null;
    setPdfDocument(null);
    setPageNumber(1);
    setLoadingDocument(true);
    setError(null);
    canvasHostRef.current?.replaceChildren();

    void (async () => {
      const pdfjs = await import('pdfjs-dist');
      if (!active) return;
      pdfjs.GlobalWorkerOptions.workerSrc = new URL(
        'pdfjs-dist/build/pdf.worker.min.mjs',
        import.meta.url,
      ).toString();

      loadingTask = pdfjs.getDocument({ url: pdfUrl });
      const document = await loadingTask.promise;
      if (!active) return;
      setPdfDocument(document);
      onPageCount?.(document.numPages);
      setLoadingDocument(false);
    })().catch(() => {
      if (active) {
        setError(t('labMeeting.previewRenderError'));
        setLoadingDocument(false);
        onError?.();
      }
    });

    return () => {
      active = false;
      if (loadingTask) void loadingTask.destroy();
    };
  }, [pdfUrl, t, onPageCount, onError]);

  useEffect(() => {
    if (!pdfDocument || stageSize.width < 1 || stageSize.height < 1) return;

    let active = true;
    let renderTask: RenderTask | null = null;
    let canvas: HTMLCanvasElement | null = null;
    setRenderingPage(true);
    setError(null);

    void (async () => {
      const page = await pdfDocument.getPage(currentPage);
      if (!active) return;
      const naturalSize = page.getViewport({ scale: 1 });
      const fitScale = Math.min(stageSize.width / naturalSize.width, stageSize.height / naturalSize.height);
      const viewport = page.getViewport({ scale: fitScale });
      const pixelScale = Math.min(
        window.devicePixelRatio || 1,
        2,
        Math.sqrt(16_000_000 / (viewport.width * viewport.height)),
      );

      canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width * pixelScale);
      canvas.height = Math.ceil(viewport.height * pixelScale);
      canvas.style.width = `${viewport.width}px`;
      canvas.style.height = `${viewport.height}px`;
      canvas.style.maxWidth = '100%';
      canvas.style.maxHeight = '100%';
      if (showPageShadow) canvas.style.boxShadow = '0 12px 40px rgba(0, 0, 0, 0.45)';

      renderTask = page.render({
        canvas,
        viewport,
        transform: [pixelScale, 0, 0, pixelScale, 0, 0],
        background: '#ffffff',
      });
      await renderTask.promise;
      if (!active) return;
      canvasHostRef.current?.replaceChildren(canvas);
      setRenderingPage(false);
    })().catch(() => {
      if (active) {
        setError(t('labMeeting.previewRenderError'));
        setRenderingPage(false);
        onError?.();
      }
    });

    return () => {
      active = false;
      renderTask?.cancel();
      if (canvas && !canvas.isConnected) {
        canvas.width = 0;
        canvas.height = 0;
      }
    };
  }, [pdfDocument, currentPage, stageSize.height, stageSize.width, showPageShadow, t, onError]);

  useEffect(() => {
    if (!pdfDocument) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.target instanceof HTMLElement && (event.target.matches('input, textarea, select') || event.target.isContentEditable)) return;
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown' || event.key === 'PageDown') {
        event.preventDefault();
        changePage(Math.min(pdfDocument.numPages, currentPage + 1));
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp' || event.key === 'PageUp') {
        event.preventDefault();
        changePage(Math.max(1, currentPage - 1));
      } else if (event.key === 'Home') {
        event.preventDefault();
        changePage(1);
      } else if (event.key === 'End') {
        event.preventDefault();
        changePage(pdfDocument.numPages);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pdfDocument, currentPage, changePage]);

  return (
    <div className="flex min-h-0 min-w-0 flex-1 bg-slate-900 text-white">
      <div ref={stageRef} data-testid="lab-meeting-slide-stage" className="relative min-h-0 min-w-0 flex-1 overflow-hidden"
        onTouchStart={(event) => {
          const touch = event.touches.length === 1 ? event.touches[0] : null;
          touchStartRef.current = touch ? { x: touch.clientX, y: touch.clientY } : null;
        }}
        onTouchEnd={(event) => {
          const start = touchStartRef.current;
          const touch = event.touches.length === 0 && event.changedTouches.length === 1
            ? event.changedTouches[0] : null;
          touchStartRef.current = null;
          if (!start || !touch || !pdfDocument) return;
          const horizontalDistance = touch.clientX - start.x;
          const verticalDistance = touch.clientY - start.y;
          if (Math.abs(horizontalDistance) < 60 || Math.abs(horizontalDistance) <= Math.abs(verticalDistance)) return;
          changePage(horizontalDistance < 0
            ? Math.min(pdfDocument.numPages, currentPage + 1)
            : Math.max(1, currentPage - 1));
        }}
        onTouchCancel={() => { touchStartRef.current = null; }}>
        <div ref={canvasHostRef} className="absolute inset-0 flex items-center justify-center" />
        {(loadingDocument || renderingPage) && !error && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-900/50 text-sm" role="status">
            <Loader2 className="mr-2 h-5 w-5 animate-spin" aria-hidden="true" />
            {t('labMeeting.loadingPreview')}
          </div>
        )}
        {error && <div role="alert" className="absolute inset-0 flex items-center justify-center p-4 text-center text-sm text-red-200">{error}</div>}
      </div>
      <span className="sr-only" role="status">{currentPage} / {pdfDocument?.numPages ?? 0}</span>
    </div>
  );
}
