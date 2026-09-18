'use client';

import { useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';

interface Point { x: number; y: number }
interface DragGesture {
  pointerId: number;
  target: HTMLButtonElement;
  offsetX: number;
  offsetY: number;
  startX: number;
  startY: number;
  moved: boolean;
}
interface FloatingChatDragOptions {
  active: boolean;
  position: Point | null;
  buttonSize: number;
  moveButton: (position: Point) => void;
  onDismiss: () => void;
}
interface FloatingChatDragResult {
  isDragging: boolean;
  isOverTrash: boolean;
  isDismissed: boolean;
  trashRef: RefObject<HTMLDivElement>;
  onPointerDown: (event: PointerEvent<HTMLButtonElement>) => void;
  onPointerMove: (event: PointerEvent<HTMLButtonElement>) => void;
  onPointerEnd: (event: PointerEvent<HTMLButtonElement>) => void;
  consumeDragClick: () => boolean;
}

/** Own pointer capture, drag cancellation and page-local dismissal for mouse and touch. */
export function useFloatingChatDrag({ active, position, buttonSize, moveButton, onDismiss }: FloatingChatDragOptions): FloatingChatDragResult {
  const gestureRef = useRef<DragGesture | null>(null);
  const suppressClickRef = useRef(false);
  const trashRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isOverTrash, setIsOverTrash] = useState(false);
  const [isDismissed, setIsDismissed] = useState(false);

  useEffect(() => {
    if (active) return;
    const gesture = gestureRef.current;
    gestureRef.current = null;
    if (gesture?.target.hasPointerCapture(gesture.pointerId)) gesture.target.releasePointerCapture(gesture.pointerId);
    setIsDragging(false);
    setIsOverTrash(false);
  }, [active]);

  // Match the dragged button's center against the rendered target, including safe-area offsets.
  const isInsideTrash = (event: PointerEvent<HTMLButtonElement>, gesture: DragGesture): boolean => {
    const bounds = trashRef.current?.getBoundingClientRect();
    if (!bounds) return false;
    const centerX = event.clientX - gesture.offsetX + buttonSize / 2;
    const centerY = event.clientY - gesture.offsetY + buttonSize / 2;
    return centerX >= bounds.left && centerX <= bounds.right && centerY >= bounds.top && centerY <= bounds.bottom;
  };

  return {
    isDragging, isOverTrash, isDismissed, trashRef,
    onPointerDown(event) {
      if (!active || !position || event.button !== 0 || gestureRef.current) return;
      suppressClickRef.current = false;
      gestureRef.current = {
        pointerId: event.pointerId, target: event.currentTarget,
        offsetX: event.clientX - position.x, offsetY: event.clientY - position.y,
        startX: event.clientX, startY: event.clientY, moved: false,
      };
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove(event) {
      const gesture = gestureRef.current;
      if (!gesture || gesture.pointerId !== event.pointerId) return;
      if (Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY) > 4) gesture.moved = true;
      if (!gesture.moved) return;
      setIsDragging(true);
      setIsOverTrash(isInsideTrash(event, gesture));
      moveButton({ x: event.clientX - gesture.offsetX, y: event.clientY - gesture.offsetY });
    },
    onPointerEnd(event) {
      const gesture = gestureRef.current;
      if (!gesture || gesture.pointerId !== event.pointerId) return;
      const shouldDismiss = event.type === 'pointerup' && gesture.moved && isInsideTrash(event, gesture);
      gestureRef.current = null;
      suppressClickRef.current = gesture.moved;
      setIsDragging(false);
      setIsOverTrash(false);
      if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
      if (shouldDismiss) {
        setIsDismissed(true);
        onDismiss();
      }
    },
    consumeDragClick() {
      const suppressed = suppressClickRef.current;
      suppressClickRef.current = false;
      return suppressed;
    },
  };
}
