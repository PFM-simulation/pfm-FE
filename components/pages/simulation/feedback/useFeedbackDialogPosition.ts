'use client';

import { useCallback, useEffect, useRef, useState, type CSSProperties, type HTMLAttributes } from 'react';

interface DialogPosition { x: number; y: number }
interface DialogSize { width: number; height: number }
interface DialogLayout {
  defaultWidth?: string;
  defaultHeight?: string;
  defaultMaxHeight?: string;
  minWidth?: number;
  minHeight?: number;
}
type DragGesture = { pointerId: number; target: HTMLButtonElement } & (
  | { kind: 'move'; offsetX: number; offsetY: number }
  | { kind: 'resize'; startX: number; startY: number; initialSize: DialogSize; origin: DialogPosition }
);

/** 화면 여백을 제외한 실제 표시 영역을 읽어 이동과 크기 조절에 같은 경계를 적용한다. */
function getViewportBounds(): { left: number; top: number; width: number; height: number } {
  const viewport = window.visualViewport;
  return {
    left: (viewport?.offsetLeft ?? 0) + 12,
    top: (viewport?.offsetTop ?? 0) + 12,
    width: Math.max(1, (viewport?.width ?? window.innerWidth) - 24),
    height: Math.max(1, (viewport?.height ?? window.innerHeight) - 24),
  };
}

/** 피드백 창의 이동·수동 크기를 관리하며 현재 보이는 화면 안에 조작 버튼을 유지한다. */
export function useFeedbackDialogPosition(open: boolean, layout: DialogLayout = {}): {
  contentRef: (element: HTMLDivElement | null) => void;
  positionStyle: CSSProperties;
  sizeStyle: CSSProperties;
  isDragging: boolean;
  isResizing: boolean;
  moveHandleProps: HTMLAttributes<HTMLButtonElement>;
  resizeHandleProps: HTMLAttributes<HTMLButtonElement>;
} {
  const [content, setContent] = useState<HTMLDivElement | null>(null);
  const [position, setPosition] = useState<DialogPosition | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const [size, setSize] = useState<DialogSize | null>(null);
  const sizeRef = useRef<DialogSize | null>(null);
  const positionRef = useRef<DialogPosition | null>(null);
  const gestureRef = useRef<DragGesture | null>(null);
  const hasMovedRef = useRef(false);

  /** 포인터 캡처를 해제해 취소·닫기 이후 이동 상태가 남지 않게 한다. */
  const endDrag = useCallback(() => {
    const gesture = gestureRef.current;
    gestureRef.current = null;
    if (gesture?.target.hasPointerCapture(gesture.pointerId)) gesture.target.releasePointerCapture(gesture.pointerId);
    setIsDragging(false);
    setIsResizing(false);
  }, []);

  /** 수동 크기를 보관하고 같은 크기의 ResizeObserver 통지로 렌더가 반복되지 않게 한다. */
  const setManualSize = useCallback((next: DialogSize | null) => {
    if (sizeRef.current?.width === next?.width && sizeRef.current?.height === next?.height) return;
    sizeRef.current = next;
    setSize(next);
  }, []);

  /** 창 크기와 visual viewport를 기준으로 경계를 보정하거나 중앙에 배치한다. */
  const moveIntoViewport = useCallback((element: HTMLDivElement, requested: DialogPosition | null, nextSize?: DialogSize) => {
    const { left, top, width, height } = getViewportBounds();
    const maxX = Math.max(left, left + width - (nextSize?.width ?? element.offsetWidth));
    const maxY = Math.max(top, top + height - (nextSize?.height ?? element.offsetHeight));
    const next = {
      x: Math.min(Math.max(left, requested?.x ?? (left + maxX) / 2), maxX),
      y: Math.min(Math.max(top, requested?.y ?? (top + maxY) / 2), maxY),
    };
    if (positionRef.current?.x === next.x && positionRef.current.y === next.y) return;
    positionRef.current = next;
    setPosition(next);
  }, []);

  /** 왼쪽 위 위치를 고정한 채 읽을 수 있는 최소 크기와 화면 오른쪽·아래 경계 안에서 조절한다. */
  const resizeFromOrigin = (origin: DialogPosition, requested: DialogSize) => {
    if (!content) return;
    const viewport = getViewportBounds();
    const maxWidth = Math.max(1, viewport.left + viewport.width - origin.x);
    const maxHeight = Math.max(1, viewport.top + viewport.height - origin.y);
    const next = {
      width: Math.min(maxWidth, Math.max(layout.minWidth ?? 280, requested.width)),
      height: Math.min(maxHeight, Math.max(layout.minHeight ?? 240, requested.height)),
    };
    hasMovedRef.current = true;
    setManualSize(next);
    moveIntoViewport(content, origin, next);
  };

  useEffect(() => {
    if (!open || !content) {
      endDrag();
      hasMovedRef.current = false;
      positionRef.current = null;
      setPosition(null);
      setManualSize(null);
      return;
    }

    const syncBounds = () => {
      const viewport = getViewportBounds();
      const manualSize = sizeRef.current;
      const nextSize = manualSize ? {
        width: Math.min(manualSize.width, viewport.width),
        height: Math.min(manualSize.height, viewport.height),
      } : undefined;
      if (nextSize) setManualSize(nextSize);
      moveIntoViewport(content, hasMovedRef.current ? positionRef.current : null, nextSize);
    };
    const onViewportChange = () => { endDrag(); syncBounds(); };
    syncBounds();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(syncBounds);
    observer?.observe(content);
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('blur', endDrag);
    window.visualViewport?.addEventListener('resize', onViewportChange);
    window.visualViewport?.addEventListener('scroll', onViewportChange);
    return () => {
      endDrag();
      observer?.disconnect();
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('blur', endDrag);
      window.visualViewport?.removeEventListener('resize', onViewportChange);
      window.visualViewport?.removeEventListener('scroll', onViewportChange);
    };
  }, [open, content, endDrag, moveIntoViewport, setManualSize]);

  return {
    contentRef: setContent,
    positionStyle: {
      left: position?.x ?? '50%',
      top: position?.y ?? '50%',
      transform: position ? 'none' : 'translate(-50%, -50%)',
    },
    sizeStyle: {
      width: size?.width ?? layout.defaultWidth ?? 'min(36rem, calc(100vw - 24px))',
      height: size?.height ?? layout.defaultHeight,
      maxWidth: 'calc(100vw - 24px)',
      maxHeight: size ? 'calc(var(--ui-viewport-height, 100dvh) - 24px)' : layout.defaultMaxHeight ?? 'calc((var(--ui-viewport-height, 100dvh) - 32px) / 2)',
    },
    isDragging,
    isResizing,
    moveHandleProps: {
      onPointerDown: event => {
        if (!content || event.button !== 0 || !event.isPrimary || gestureRef.current) return;
        const bounds = content.getBoundingClientRect();
        gestureRef.current = { kind: 'move', pointerId: event.pointerId, target: event.currentTarget,
          offsetX: event.clientX - bounds.x, offsetY: event.clientY - bounds.y };
        event.currentTarget.setPointerCapture(event.pointerId);
        event.currentTarget.focus();
        setIsDragging(true);
        event.preventDefault();
      },
      onPointerMove: event => {
        const gesture = gestureRef.current;
        if (gesture?.kind !== 'move' || gesture.pointerId !== event.pointerId || !content) return;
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
    resizeHandleProps: {
      onPointerDown: event => {
        if (!content || event.button !== 0 || !event.isPrimary || gestureRef.current) return;
        const bounds = content.getBoundingClientRect();
        gestureRef.current = {
          kind: 'resize', pointerId: event.pointerId, target: event.currentTarget,
          startX: event.clientX, startY: event.clientY,
          initialSize: { width: bounds.width, height: bounds.height }, origin: { x: bounds.x, y: bounds.y },
        };
        event.currentTarget.setPointerCapture(event.pointerId);
        event.currentTarget.focus({ preventScroll: true });
        setIsResizing(true);
        event.preventDefault();
      },
      onPointerMove: event => {
        const gesture = gestureRef.current;
        if (gesture?.kind !== 'resize' || gesture.pointerId !== event.pointerId) return;
        resizeFromOrigin(gesture.origin, {
          width: gesture.initialSize.width + event.clientX - gesture.startX,
          height: gesture.initialSize.height + event.clientY - gesture.startY,
        });
      },
      onPointerUp: event => { if (gestureRef.current?.pointerId === event.pointerId) endDrag(); },
      onPointerCancel: event => { if (gestureRef.current?.pointerId === event.pointerId) endDrag(); },
      onLostPointerCapture: event => { if (gestureRef.current?.pointerId === event.pointerId) endDrag(); },
      onKeyDown: event => {
        if (!content) return;
        if (event.key === 'Home') {
          event.preventDefault();
          endDrag();
          hasMovedRef.current = false;
          setManualSize(null);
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
        resizeFromOrigin({ x: bounds.x, y: bounds.y }, {
          width: bounds.width + direction[event.key].x * step,
          height: bounds.height + direction[event.key].y * step,
        });
      },
    },
  };
}
