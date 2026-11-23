'use client';

import { useEffect, useRef, useState, type DragEventHandler } from 'react';

interface LabMeetingUploadDropOptions {
  folderId: string | null;
  disabled: boolean;
  uploadFile: (file: File) => Promise<void>;
}

interface LabMeetingUploadDrop {
  isDesktop: boolean;
  isDragging: boolean;
  errorKey: string | null;
  onDragEnter: DragEventHandler<HTMLElement>;
  onDragOver: DragEventHandler<HTMLElement>;
  onDragLeave: DragEventHandler<HTMLElement>;
  onDrop: DragEventHandler<HTMLElement>;
}

function containsFiles(transfer: DataTransfer | null): boolean {
  return !!transfer && Array.from(transfer.types).includes('Files');
}

/** Accepts an OS file in the open desktop folder without changing internal file moves. */
export function useLabMeetingUploadDrop({
  folderId, disabled, uploadFile,
}: LabMeetingUploadDropOptions): LabMeetingUploadDrop {
  const [isDesktop, setIsDesktop] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const dragDepth = useRef(0);
  const uploading = useRef(false);
  const canDrop = isDesktop && !!folderId && !disabled;

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia('(min-width: 768px)');
    const update = () => setIsDesktop(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    dragDepth.current = 0;
    setIsDragging(false);
    setErrorKey(null);
  }, [folderId, disabled, isDesktop]);

  useEffect(() => {
    if (!isDesktop) return;
    const reset = () => {
      dragDepth.current = 0;
      setIsDragging(false);
    };
    // A miss outside the upload area must not navigate the browser to the local file.
    const preventFileNavigation = (event: DragEvent) => {
      if (!containsFiles(event.dataTransfer)) return;
      if (!event.defaultPrevented && event.dataTransfer) event.dataTransfer.dropEffect = 'none';
      event.preventDefault();
      if (event.type === 'drop') reset();
    };
    window.addEventListener('dragover', preventFileNavigation);
    window.addEventListener('drop', preventFileNavigation);
    window.addEventListener('dragend', reset);
    window.addEventListener('blur', reset);
    return () => {
      window.removeEventListener('dragover', preventFileNavigation);
      window.removeEventListener('drop', preventFileNavigation);
      window.removeEventListener('dragend', reset);
      window.removeEventListener('blur', reset);
    };
  }, [isDesktop]);

  const onDragEnter: DragEventHandler<HTMLElement> = (event) => {
    if (!canDrop || !containsFiles(event.dataTransfer)) return;
    event.preventDefault();
    dragDepth.current += 1;
    setIsDragging(true);
  };

  const onDragOver: DragEventHandler<HTMLElement> = (event) => {
    if (!isDesktop || !containsFiles(event.dataTransfer)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = canDrop ? 'copy' : 'none';
  };

  const onDragLeave: DragEventHandler<HTMLElement> = (event) => {
    if (!containsFiles(event.dataTransfer)) return;
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setIsDragging(false);
  };

  const onDrop: DragEventHandler<HTMLElement> = (event) => {
    if (!isDesktop || !containsFiles(event.dataTransfer)) return;
    event.preventDefault();
    dragDepth.current = 0;
    setIsDragging(false);
    if (!canDrop || uploading.current) return;

    const files = Array.from(event.dataTransfer.files);
    const hasDirectory = Array.from(event.dataTransfer.items ?? []).some(
      (item) => item.kind === 'file' && item.webkitGetAsEntry?.()?.isDirectory,
    );
    if (hasDirectory || files.length !== 1) {
      setErrorKey('labMeeting.dropSingleFile');
      return;
    }

    setErrorKey(null);
    uploading.current = true;
    void uploadFile(files[0]).catch(() => {
      // The workspace owns validation and server errors, including file size/type failures.
    }).finally(() => { uploading.current = false; });
  };

  return { isDesktop, isDragging, errorKey, onDragEnter, onDragOver, onDragLeave, onDrop };
}
