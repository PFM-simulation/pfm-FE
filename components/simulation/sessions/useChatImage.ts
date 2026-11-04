'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { ChatImage } from '@/lib/api/chatImages';
import { acquireChatImage } from '@/lib/chatImageCache';
import { getAuthSessionEpoch } from '@/lib/authSessionEvents';
import { subscribeChatImagesDeleted } from '@/lib/chatImageEvents';

type ImageState = { status: 'idle' | 'loading' | 'ready' | 'error'; objectUrl: string | null };

/** Observe the chat viewport, retain the original while displayed, and ignore late resource completions. */
export function useChatImage(sessionId: string, image: ChatImage, expanded: boolean) {
  const elementRef = useRef<HTMLElement | null>(null);
  const epochRef = useRef(getAuthSessionEpoch());
  const deletedRef = useRef(false);
  const [nearViewport, setNearViewport] = useState(false);
  const [retryVersion, setRetryVersion] = useState(0);
  const [state, setState] = useState<ImageState>({ status: 'idle', objectUrl: null });
  const { assetId, contentUrl, mimeType, byteSize, width, height, altText } = image;
  const stableImage = useMemo(() => ({ assetId, contentUrl, mimeType, byteSize, width, height, altText }),
    [assetId, contentUrl, mimeType, byteSize, width, height, altText]);
  // A new reply can move across the viewport during smooth scrolling. Finish
  // its in-flight download before releasing an offscreen lease; unmount and
  // access invalidation still cancel immediately through the existing cache.
  const retainLease = nearViewport || expanded || state.status === 'loading';

  useEffect(() => subscribeChatImagesDeleted(deletedSessionId => {
    if (deletedSessionId !== sessionId) return;
    deletedRef.current = true;
    setState({ status: 'error', objectUrl: null });
  }), [sessionId]);

  useEffect(() => {
    const element = elementRef.current;
    if (!element) return;
    if (typeof IntersectionObserver === 'undefined') {
      setNearViewport(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => setNearViewport(entry.isIntersecting), { rootMargin: '240px' });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let active = true;
    setState({ status: 'idle', objectUrl: null });
    if (!retainLease) return;
    if (deletedRef.current || epochRef.current !== getAuthSessionEpoch()) {
      setState({ status: 'error', objectUrl: null });
      return;
    }
    setState({ status: 'loading', objectUrl: null });
    try {
      const lease = acquireChatImage(sessionId, stableImage, epochRef.current, () => {
        if (active) setState({ status: 'error', objectUrl: null });
      });
      lease.originalUrl.then(objectUrl => {
        if (active && !deletedRef.current && lease.isValid() && epochRef.current === getAuthSessionEpoch()) {
          setState({ status: 'ready', objectUrl });
        }
      }).catch(() => {
        if (active) setState({ status: 'error', objectUrl: null });
      });
      return () => { active = false; lease.release(); };
    } catch {
      setState({ status: 'error', objectUrl: null });
    }
    return () => { active = false; };
  }, [sessionId, stableImage, retainLease, retryVersion]);

  return { elementRef, ...state, retry: () => setRetryVersion(version => version + 1) };
}
