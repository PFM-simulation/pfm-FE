'use client';

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { LabMeetingFile } from '@/lib/api/labMeetings';

interface FileDragState {
  file: LabMeetingFile;
  x: number;
  y: number;
  targetFolderId: string | null;
}

/** Owns mouse and touch pointer gestures; the workspace owns the saved move. */
export function useLabMeetingFileDrag(
  folderIds: string[],
  disabled: boolean,
  onMove: (file: LabMeetingFile, folderId: string) => Promise<void>,
) {
  const [drag, setDrag] = useState<FileDragState | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);
  const validFolderIds = useRef(new Set(folderIds));
  validFolderIds.current = new Set(folderIds);

  const cancelDrag = useCallback(() => {
    cleanupRef.current?.();
    cleanupRef.current = null;
    setDrag(null);
  }, []);

  useEffect(() => cancelDrag, [cancelDrag]);
  useEffect(() => {
    if (disabled) cancelDrag();
  }, [cancelDrag, disabled]);

  const beginDrag = useCallback((event: ReactPointerEvent<HTMLElement>, file: LabMeetingFile) => {
    if (disabled || event.button !== 0 || validFolderIds.current.size < 2) return;
    event.preventDefault();
    cancelDrag();

    const pointerId = event.pointerId;
    const startX = event.clientX;
    const startY = event.clientY;
    let active = false;

    const targetAt = (x: number, y: number): string | null => {
      const element = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-lab-drop-folder-id]');
      const folderId = element?.dataset.labDropFolderId ?? null;
      return folderId && folderId !== file.folderId && validFolderIds.current.has(folderId) ? folderId : null;
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onMovePointer);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
      window.removeEventListener('blur', onPointerCancel);
    };

    const onMovePointer = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== pointerId) return;
      if (!active && Math.hypot(moveEvent.clientX - startX, moveEvent.clientY - startY) < 6) return;
      active = true;
      moveEvent.preventDefault();
      setDrag({ file, x: moveEvent.clientX, y: moveEvent.clientY,
        targetFolderId: targetAt(moveEvent.clientX, moveEvent.clientY) });
    };

    const onPointerUp = (upEvent: PointerEvent) => {
      if (upEvent.pointerId !== pointerId) return;
      const destination = active ? targetAt(upEvent.clientX, upEvent.clientY) : null;
      cancelDrag();
      if (destination) void onMove(file, destination).catch(() => undefined);
    };

    const onPointerCancel = () => cancelDrag();

    cleanupRef.current = cleanup;
    window.addEventListener('pointermove', onMovePointer, { passive: false });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
    window.addEventListener('blur', onPointerCancel);
  }, [cancelDrag, disabled, onMove]);

  return { drag, beginDrag, cancelDrag };
}
