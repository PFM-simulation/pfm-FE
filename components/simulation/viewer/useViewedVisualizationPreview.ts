'use client';

import { useCallback, useEffect, useRef } from 'react';
import { saveVisualizationPreview, type VisualizationPreview } from '@/lib/api/visualizationPreview';
import { subscribeAuthSessionChanged } from '@/lib/authSessionEvents';
import { resizeViewedPreview } from './viewedPreviewCapture';

type ViewedFrame = Omit<VisualizationPreview, 'imageDataUrl'>;
type Capture = () => Promise<string | null>;

/** Keeps only the most recent painted frame, batches playback writes and isolates authentication changes. */
export function useViewedVisualizationPreview(): (frame: ViewedFrame, capture: Capture) => void {
  const generation = useRef(0);
  const pending = useRef<VisualizationPreview | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requests = useRef(new Set<AbortController>());
  const active = useRef(true);
  const flush = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    const preview = pending.current;
    pending.current = null;
    if (!preview || !active.current) return;
    const abort = new AbortController();
    requests.current.add(abort);
    void saveVisualizationPreview(preview, { signal: abort.signal, timeoutMs: 10000 })
      .catch(() => { /* A failed optional preview write must not interrupt visualization. Next view retries. */ })
      .finally(() => requests.current.delete(abort));
  }, []);

  useEffect(() => {
    active.current = true;
    const unsubscribe = subscribeAuthSessionChanged(() => {
      active.current = false;
      generation.current += 1;
      pending.current = null;
      if (timer.current !== null) clearTimeout(timer.current);
      timer.current = null;
      requests.current.forEach(request => request.abort());
    });
    return () => {
      flush();
      active.current = false;
      generation.current += 1;
      unsubscribe();
    };
  }, [flush]);

  return useCallback((frame: ViewedFrame, capture: Capture) => {
    const current = ++generation.current;
    // Two animation frames allow a browser paint before capturing the displayed scene.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (!active.current || current !== generation.current) return;
      void capture().then(async image => {
        if (!image) return;
        const imageDataUrl = await resizeViewedPreview(image);
        if (!active.current || current !== generation.current) return;
        pending.current = { ...frame, imageDataUrl };
        if (timer.current !== null) clearTimeout(timer.current);
        timer.current = setTimeout(flush, 600);
      }).catch(() => { /* Unavailable canvas does not replace the last successfully viewed image. */ });
    }));
  }, [flush]);
}
