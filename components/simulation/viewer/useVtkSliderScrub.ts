'use client';

import { useEffect, useRef, useState } from 'react';

const PREVIEW_INTERVAL_MS = 100;

/** Preview while dragging, coalescing moves to the latest target. Release/keyboard stay immediate. */
export function useVtkSliderScrub(value: number, onCommit: (value: number) => void) {
  const [draft, setDraft] = useState(value);
  const dragging = useRef(false);
  const draftRef = useRef(value);
  const committedRef = useRef(value);
  const onCommitRef = useRef(onCommit);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastPreviewAt = useRef(-Infinity);

  useEffect(() => { onCommitRef.current = onCommit; }, [onCommit]);
  useEffect(() => () => {
    if (timerRef.current !== null) clearTimeout(timerRef.current);
  }, []);

  const clearPreview = () => {
    if (timerRef.current !== null) clearTimeout(timerRef.current);
    timerRef.current = null;
  };

  const publish = (next: number) => {
    if (committedRef.current === next) return;
    committedRef.current = next;
    lastPreviewAt.current = performance.now();
    onCommitRef.current(next);
  };

  useEffect(() => {
    committedRef.current = value;
    if (!dragging.current) {
      draftRef.current = value;
      setDraft(value);
    }
  }, [value]);

  const commit = (next: number) => {
    clearPreview();
    dragging.current = false;
    draftRef.current = next;
    setDraft(next);
    publish(next);
  };

  return {
    value: draft,
    start: () => { dragging.current = true; lastPreviewAt.current = -Infinity; },
    change: (next: number) => {
      draftRef.current = next;
      setDraft(next);
      if (!dragging.current) { commit(next); return; }
      if (timerRef.current !== null) return;
      const delay = PREVIEW_INTERVAL_MS - (performance.now() - lastPreviewAt.current);
      if (delay <= 0) publish(next);
      else timerRef.current = setTimeout(() => {
        timerRef.current = null;
        if (dragging.current) publish(draftRef.current);
      }, delay);
    },
    commit,
    finish: () => { if (dragging.current) commit(draftRef.current); },
    cancel: () => {
      clearPreview();
      dragging.current = false;
      // A cancelled gesture keeps the last published preview, discarding only pending moves.
      draftRef.current = committedRef.current;
      setDraft(committedRef.current);
    },
  };
}
