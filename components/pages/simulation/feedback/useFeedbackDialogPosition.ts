'use client';

import { useCallback, useEffect, useRef, useState, type CSSProperties, type HTMLAttributes } from 'react';

interface DialogPosition { x: number; y: number }
interface DragGesture { pointerId: number; target: HTMLButtonElement; offsetX: number; offsetY: number }

/** 피드백 창만 이동하며 현재 보이는 화면 안에 제목과 닫기 버튼을 유지한다. */
export function useFeedbackDialogPosition(open: boolean): {
  contentRef: (element: HTMLDivElement | null) => void;
  positionStyle: CSSProperties;
  isDragging: boolean;
  moveHandleProps: HTMLAttributes<HTMLButtonElement>;
} {
  const [content, setContent] = useState<HTMLDivElement | null>(null);
  const [position, setPosition] = useState<DialogPosition | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const positionRef = useRef<DialogPosition | null>(null);
  const gestureRef = useRef<DragGesture | null>(null);
  const hasMovedRef = useRef(false);

  /** 포인터 캡처를 해제해 취소·닫기 이후 이동 상태가 남지 않게 한다. */
  const endDrag = useCallback(() => {
    const gesture = gestureRef.current;
    gestureRef.current = null;
    if (gesture?.target.hasPointerCapture(gesture.pointerId)) gesture.target.releasePointerCapture(gesture.pointerId);
    setIsDragging(false);
  }, []);

  /** 창 크기와 visual viewport를 기준으로 경계를 보정하거나 중앙에 배치한다. */
  const moveIntoViewport = useCallback((element: HTMLDivElement, requested: DialogPosition | null) => {
    const viewport = window.visualViewport;
    const left = (viewport?.offsetLeft ?? 0) + 12;
    const top = (viewport?.offsetTop ?? 0) + 12;
    const availableWidth = (viewport?.width ?? window.innerWidth) - 24;
    const availableHeight = (viewport?.height ?? window.innerHeight) - 24;
    const maxX = Math.max(left, left + availableWidth - element.offsetWidth);
    const maxY = Math.max(top, top + availableHeight - element.offsetHeight);
    const next = {
      x: Math.min(Math.max(left, requested?.x ?? (left + maxX) / 2), maxX),
      y: Math.min(Math.max(top, requested?.y ?? (top + maxY) / 2), maxY),
    };
    if (positionRef.current?.x === next.x && positionRef.current.y === next.y) return;
    positionRef.current = next;
    setPosition(next);
  }, []);

  useEffect(() => {
    if (!open || !content) {
      endDrag();
      hasMovedRef.current = false;
      positionRef.current = null;
      setPosition(null);
      return;
    }

    const syncBounds = () => moveIntoViewport(content, hasMovedRef.current ? positionRef.current : null);
    syncBounds();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(syncBounds);
    observer?.observe(content);
    window.addEventListener('resize', syncBounds);
    window.visualViewport?.addEventListener('resize', syncBounds);
    window.visualViewport?.addEventListener('scroll', syncBounds);
    return () => {
      endDrag();
      observer?.disconnect();
      window.removeEventListener('resize', syncBounds);
      window.visualViewport?.removeEventListener('resize', syncBounds);
      window.visualViewport?.removeEventListener('scroll', syncBounds);
    };
  }, [open, content, endDrag, moveIntoViewport]);

  return {
    contentRef: setContent,
    positionStyle: {
      left: position?.x ?? '50%',
      top: position?.y ?? '50%',
      transform: position ? 'none' : 'translate(-50%, -50%)',
    },
    isDragging,
    moveHandleProps: {
      onPointerDown: event => {
        if (!content || event.button !== 0 || !event.isPrimary || gestureRef.current) return;
        const bounds = content.getBoundingClientRect();
        gestureRef.current = { pointerId: event.pointerId, target: event.currentTarget,
          offsetX: event.clientX - bounds.x, offsetY: event.clientY - bounds.y };
        event.currentTarget.setPointerCapture(event.pointerId);
        event.currentTarget.focus();
        setIsDragging(true);
        event.preventDefault();
      },
      onPointerMove: event => {
        const gesture = gestureRef.current;
        if (!gesture || gesture.pointerId !== event.pointerId || !content) return;
        hasMovedRef.current = true;
        moveIntoViewport(content, { x: event.clientX - gesture.offsetX, y: event.clientY - gesture.offsetY });
      },
      onPointerUp: event => { if (gestureRef.current?.pointerId === event.pointerId) endDrag(); },
      onPointerCancel: event => { if (gestureRef.current?.pointerId === event.pointerId) endDrag(); },
      onLostPointerCapture: event => { if (gestureRef.current?.pointerId === event.pointerId) endDrag(); },
      onKeyDown: event => {
        if (!content) return;
        if (event.key === 'Home') {
          event.preventDefault();
          hasMovedRef.current = false;
          moveIntoViewport(content, null);
          return;
        }
        const direction: Record<string, DialogPosition> = {
          ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 },
          ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 },
        };
        if (!direction[event.key]) return;
        event.preventDefault();
        const bounds = content.getBoundingClientRect();
        const step = event.shiftKey ? 40 : 16;
        hasMovedRef.current = true;
        moveIntoViewport(content, { x: bounds.x + direction[event.key].x * step, y: bounds.y + direction[event.key].y * step });
      },
    },
  };
}
