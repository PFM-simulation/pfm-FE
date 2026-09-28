'use client';

import { useLayoutEffect, useState, type CSSProperties, type RefObject } from 'react';

/** Non-modal portal geometry: follows an anchor without inheriting a clipped canvas/sidebar. */
export function useAnchoredPanelPosition(
  open: boolean,
  anchor: RefObject<HTMLElement>,
  panel: RefObject<HTMLElement>,
  side: 'left' | 'right',
  align: 'top' | 'bottom',
  maximumWidth = 320,
  maximumHeight = 420,
): CSSProperties {
  const [position, setPosition] = useState<CSSProperties>({ visibility: 'hidden' });
  useLayoutEffect(() => {
    if (!open) { setPosition({ visibility: 'hidden' }); return; }
    const update = () => {
      if (!anchor.current || !panel.current) return;
      const viewport = window.visualViewport;
      const leftEdge = (viewport?.offsetLeft ?? 0) + 10;
      const topEdge = (viewport?.offsetTop ?? 0) + 10;
      const width = Math.min(maximumWidth, (viewport?.width ?? innerWidth) - 20);
      const maxHeight = Math.min(maximumHeight, (viewport?.height ?? innerHeight) - 20);
      const rightEdge = leftEdge + (viewport?.width ?? innerWidth) - 20;
      const bottomEdge = topEdge + (viewport?.height ?? innerHeight) - 20;
      const bounds = anchor.current.getBoundingClientRect();
      const height = Math.min(panel.current.offsetHeight, maxHeight);
      const requestedLeft = side === 'right' ? bounds.right + 8 : bounds.left - width - 8;
      const requestedTop = align === 'top' ? bounds.top : bounds.bottom - height;
      setPosition({ position: 'fixed', visibility: 'visible', width, maxHeight,
        left: Math.max(leftEdge, Math.min(requestedLeft, rightEdge - width)),
        top: Math.max(topEdge, Math.min(requestedTop, bottomEdge - height)) });
    };
    update();
    // ResizeObserver does not report translation while the legend is dragged.
    // Follow only the open panel's small anchor; no VTK/render state is touched.
    let frame = 0;
    let lastAnchorBounds = '';
    const followAnchor = () => {
      const bounds = anchor.current?.getBoundingClientRect();
      const nextBounds = bounds ? `${bounds.left},${bounds.top},${bounds.width},${bounds.height}` : '';
      if (nextBounds !== lastAnchorBounds) {
        lastAnchorBounds = nextBounds;
        update();
      }
      frame = requestAnimationFrame(followAnchor);
    };
    frame = requestAnimationFrame(followAnchor);
    const observer = new ResizeObserver(update);
    if (panel.current) observer.observe(panel.current);
    if (anchor.current) observer.observe(anchor.current);
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    window.visualViewport?.addEventListener('resize', update);
    window.visualViewport?.addEventListener('scroll', update);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
      window.visualViewport?.removeEventListener('resize', update);
      window.visualViewport?.removeEventListener('scroll', update);
    };
  }, [open, anchor, panel, side, align, maximumWidth, maximumHeight]);
  return position;
}
