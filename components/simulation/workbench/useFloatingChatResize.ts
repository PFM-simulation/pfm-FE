'use client';

import { useCallback, useEffect, useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { usePersistentWorkbenchSize } from './usePersistentWorkbenchSize';

export const FLOATING_CHAT_VIEWPORT_GAP = 16;
export const FLOATING_CHAT_BUTTON_SIZE = 72;
const POPUP_GAP = 12;
const DEFAULT_SIZE = { width: 440, height: 620 };
const MIN_SIZE = { width: 320, height: 320 };
const KEYBOARD_STEP = 16;

export interface FloatingChatViewport {
  width: number;
  height: number;
  left: number;
  top: number;
}

/** Scale with the usable viewport, retaining a 44px minimum pointer/touch target. */
export function getFloatingChatButtonSize(viewport: FloatingChatViewport): number {
  return Math.round(Math.max(44, Math.min(FLOATING_CHAT_BUTTON_SIZE, viewport.width * 0.045, viewport.height * 0.075)));
}

interface Point {
  x: number;
  y: number;
}

interface PopupLayout {
  width: number;
  height: number;
  left: number;
  top: number;
  maxWidth: number;
  maxHeight: number;
  growsLeft: boolean;
  growsUp: boolean;
}

interface ResizeGesture {
  pointerId: number;
  target: HTMLButtonElement;
  startX: number;
  startY: number;
  layout: PopupLayout;
}

interface FloatingChatResizeOptions {
  viewport: FloatingChatViewport | null;
  position: Point | null;
  active: boolean;
}

interface FloatingChatResizeResult {
  layout: PopupLayout | null;
  onPointerDown: (event: PointerEvent<HTMLButtonElement>) => void;
  onPointerMove: (event: PointerEvent<HTMLButtonElement>) => void;
  onPointerEnd: (event: PointerEvent<HTMLButtonElement>) => void;
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
}

function constrainSize(value: number, minimum: number, maximum: number): number {
  return Math.max(Math.min(minimum, maximum), Math.min(value, maximum));
}

/** Keeps the button-facing edges anchored while the opposite corner expands into available space. */
function getPopupLayout(
  viewport: FloatingChatViewport,
  position: Point,
  size: { width: number; height: number },
): PopupLayout {
  const buttonSize = getFloatingChatButtonSize(viewport);
  const leftLimit = viewport.left + FLOATING_CHAT_VIEWPORT_GAP;
  const topLimit = viewport.top + FLOATING_CHAT_VIEWPORT_GAP;
  const rightLimit = viewport.left + viewport.width - FLOATING_CHAT_VIEWPORT_GAP;
  const bottomLimit = viewport.top + viewport.height - FLOATING_CHAT_VIEWPORT_GAP;
  const growsLeft = position.x + buttonSize / 2 >= viewport.left + viewport.width / 2;
  const horizontalAnchor = growsLeft ? Math.min(position.x + buttonSize, rightLimit) : position.x;
  const availableAbove = Math.max(0, position.y - POPUP_GAP - topLimit);
  const availableBelow = Math.max(0, bottomLimit - position.y - buttonSize - POPUP_GAP);
  const growsUp = availableAbove >= availableBelow;
  const maxWidth = Math.max(0, growsLeft ? horizontalAnchor - leftLimit : rightLimit - horizontalAnchor);
  const maxHeight = growsUp ? availableAbove : availableBelow;
  const width = constrainSize(size.width, MIN_SIZE.width, maxWidth);
  const height = constrainSize(size.height, MIN_SIZE.height, maxHeight);

  return {
    width,
    height,
    left: growsLeft ? horizontalAnchor - width : horizontalAnchor,
    top: growsUp ? position.y - POPUP_GAP - height : position.y + buttonSize + POPUP_GAP,
    maxWidth,
    maxHeight,
    growsLeft,
    growsUp,
  };
}

/** Owns transient resize gestures and the preferred size, independently of chat/session state. */
export function useFloatingChatResize({ viewport, position, active }: FloatingChatResizeOptions): FloatingChatResizeResult {
  const [width, setWidth] = usePersistentWorkbenchSize('floatingChatWidth', DEFAULT_SIZE.width);
  const [height, setHeight] = usePersistentWorkbenchSize('floatingChatHeight', DEFAULT_SIZE.height);
  const preferredSize = { width, height };
  const gestureRef = useRef<ResizeGesture | null>(null);
  const layout = viewport && position ? getPopupLayout(viewport, position, preferredSize) : null;

  const stopResize = useCallback(() => {
    const gesture = gestureRef.current;
    gestureRef.current = null;
    if (gesture?.target.hasPointerCapture(gesture.pointerId)) {
      gesture.target.releasePointerCapture(gesture.pointerId);
    }
  }, []);

  useEffect(() => {
    // A moved anchor, keyboard/viewport resize, close or unmount invalidates drag coordinates.
    stopResize();
    window.addEventListener('blur', stopResize);
    return () => {
      stopResize();
      window.removeEventListener('blur', stopResize);
    };
  }, [active, position, stopResize, viewport]);

  const applyDelta = (base: PopupLayout, deltaX: number, deltaY: number) => {
    setWidth(constrainSize(base.width + deltaX * (base.growsLeft ? -1 : 1), MIN_SIZE.width, base.maxWidth));
    setHeight(constrainSize(base.height + deltaY * (base.growsUp ? -1 : 1), MIN_SIZE.height, base.maxHeight));
  };

  return {
    layout,
    onPointerDown: event => {
      if (!active || !layout || event.button !== 0 || !event.isPrimary) return;
      event.preventDefault();
      event.stopPropagation();
      stopResize();
      event.currentTarget.focus({ preventScroll: true });
      gestureRef.current = {
        pointerId: event.pointerId,
        target: event.currentTarget,
        startX: event.clientX,
        startY: event.clientY,
        layout,
      };
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove: event => {
      const gesture = gestureRef.current;
      if (!gesture || gesture.pointerId !== event.pointerId) return;
      event.preventDefault();
      applyDelta(gesture.layout, event.clientX - gesture.startX, event.clientY - gesture.startY);
    },
    onPointerEnd: event => {
      if (gestureRef.current?.pointerId === event.pointerId) stopResize();
    },
    onKeyDown: event => {
      if (!active || !layout) return;
      const step = event.shiftKey ? KEYBOARD_STEP * 2 : KEYBOARD_STEP;
      const delta = {
        ArrowLeft: { x: -step, y: 0 },
        ArrowRight: { x: step, y: 0 },
        ArrowUp: { x: 0, y: -step },
        ArrowDown: { x: 0, y: step },
      }[event.key];
      if (!delta) return;
      event.preventDefault();
      event.stopPropagation();
      applyDelta(layout, delta.x, delta.y);
    },
  };
}
