'use client';

import { useEffect, useRef, useState } from 'react';

/** Pointer/touch moves update only the thumb; release commits once. Keyboard stays immediate. */
export function useVtkSliderScrub(value: number, onCommit: (value: number) => void) {
  const [draft, setDraft] = useState(value);
  const dragging = useRef(false);
  const draftRef = useRef(value);
  const committedRef = useRef(value);

  useEffect(() => {
    committedRef.current = value;
    if (!dragging.current) {
      draftRef.current = value;
      setDraft(value);
    }
  }, [value]);

  const commit = (next: number) => {
    dragging.current = false;
    draftRef.current = next;
    setDraft(next);
    if (committedRef.current === next) return;
    committedRef.current = next;
    onCommit(next);
  };

  return {
    value: draft,
    start: () => { dragging.current = true; },
    change: (next: number) => {
      draftRef.current = next;
      setDraft(next);
      if (!dragging.current) commit(next);
    },
    commit,
    finish: () => { if (dragging.current) commit(draftRef.current); },
    cancel: () => {
      dragging.current = false;
      draftRef.current = value;
      setDraft(value);
    },
  };
}
