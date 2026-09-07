'use client';

import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { readWorkbenchSize, writeWorkbenchSize, type WorkbenchSizeKey } from './workbenchLayoutStorage';

/** Stores user intent, not viewport-clamped render sizes. Mount never overwrites the saved value. */
export function usePersistentWorkbenchSize(key: WorkbenchSizeKey, fallback: number, enabled = true): [number, Dispatch<SetStateAction<number>>] {
  const [value, setValue] = useState(fallback);
  const current = useRef(value);
  useEffect(() => {
    current.current = (enabled ? readWorkbenchSize(key) : null) ?? fallback;
    setValue(current.current);
  }, [key, fallback, enabled]);
  const update = useCallback<Dispatch<SetStateAction<number>>>(next => {
    const resolved = typeof next === 'function' ? next(current.current) : next;
    if (!Number.isFinite(resolved)) return;
    current.current = resolved;
    setValue(resolved);
    if (enabled) writeWorkbenchSize(key, resolved);
  }, [key, enabled]);
  return [value, update];
}
