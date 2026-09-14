'use client';

import { useEffect, useRef, useState, type HTMLAttributes, type RefObject } from 'react';
import { readResearchPopupPosition, saveResearchPopupPosition, type ResearchPopupPosition } from './homePublicationPopupStorage';

interface ResearchPopupDrag {
  cardRef: RefObject<HTMLElement>;
  position: ResearchPopupPosition | null;
  isDragging: boolean;
  headerEvents: HTMLAttributes<HTMLElement>;
}

/** Keep the entire card inside the current visual viewport. */
function clampPopupPosition(position: ResearchPopupPosition, card: HTMLElement): ResearchPopupPosition {
  const viewport = window.visualViewport;
  const left = (viewport?.offsetLeft ?? 0) + 12;
  const top = (viewport?.offsetTop ?? 0) + 12;
  const width = viewport?.width ?? window.innerWidth;
  const height = viewport?.height ?? window.innerHeight;
  return {
    x: Math.min(Math.max(left, position.x), Math.max(left, left + width - card.offsetWidth - 24)),
    y: Math.min(Math.max(top, position.y), Math.max(top, top + height - card.offsetHeight - 24)),
  };
}

/** Header-only pointer capture; controls remain native, and mobile never receives drag handlers. */
export function useResearchPopupDrag(isDesktop: boolean, isVisible: boolean): ResearchPopupDrag {
  const cardRef = useRef<HTMLElement>(null);
  const positionRef = useRef<ResearchPopupPosition | null>(null);
  const dragRef = useRef<{ pointerId: number; offsetX: number; offsetY: number } | null>(null);
  const [position, setPosition] = useState<ResearchPopupPosition | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    if (!isDesktop || !isVisible || !cardRef.current) {
      dragRef.current = null;
      setIsDragging(false);
      return;
    }
    positionRef.current = readResearchPopupPosition() ?? { x: 20, y: 80 };
    const syncBounds = () => {
      if (!cardRef.current || !positionRef.current) return;
      const next = clampPopupPosition(positionRef.current, cardRef.current);
      positionRef.current = next;
      setPosition(next);
      saveResearchPopupPosition(next);
    };
    syncBounds();
    const observer = new ResizeObserver(syncBounds);
    observer.observe(cardRef.current);
    window.addEventListener('resize', syncBounds);
    window.visualViewport?.addEventListener('resize', syncBounds);
    window.visualViewport?.addEventListener('scroll', syncBounds);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', syncBounds);
      window.visualViewport?.removeEventListener('resize', syncBounds);
      window.visualViewport?.removeEventListener('scroll', syncBounds);
    };
  }, [isDesktop, isVisible]);

  const endDrag = () => {
    dragRef.current = null;
    setIsDragging(false);
    if (positionRef.current) saveResearchPopupPosition(positionRef.current);
  };

  return {
    cardRef, position, isDragging,
    headerEvents: !isDesktop ? {} : {
      onPointerDown: event => {
        if (event.button !== 0 || !event.isPrimary || !cardRef.current
          || (event.target as HTMLElement).closest('button, a, select, input')) return;
        const bounds = cardRef.current.getBoundingClientRect();
        dragRef.current = { pointerId: event.pointerId, offsetX: event.clientX - bounds.x, offsetY: event.clientY - bounds.y };
        event.currentTarget.setPointerCapture(event.pointerId);
        setIsDragging(true);
        event.preventDefault();
      },
      onPointerMove: event => {
        const drag = dragRef.current;
        if (!drag || drag.pointerId !== event.pointerId || !cardRef.current) return;
        const next = clampPopupPosition({ x: event.clientX - drag.offsetX, y: event.clientY - drag.offsetY }, cardRef.current);
        positionRef.current = next;
        setPosition(next);
      },
      onPointerUp: endDrag,
      onPointerCancel: endDrag,
      onLostPointerCapture: endDrag,
    },
  };
}
