'use client';

import { useCallback, useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';
import { INTEGRATED_CHART_GEOMETRY as geometry } from './IntegratedChartTypes';
import { integratedDragPan, integratedWheelPan, type IntegratedViewportAxis } from './integratedChartViewport';

interface PointerDrag { pointerId: number; x: number; y: number }
interface IntegratedPlotNavigation {
  svgRef: RefObject<SVGSVGElement>;
  panReady: boolean;
  dragging: boolean;
  beginDrag: (event: PointerEvent<SVGSVGElement>) => boolean;
  moveDrag: (event: PointerEvent<SVGSVGElement>) => boolean;
  endDrag: (event: PointerEvent<SVGSVGElement>) => void;
  cancelDrag: () => void;
}

/** Own pointer capture and modifier lifecycle per SVG; chart navigation never handles form shortcuts. */
export function useIntegratedPlotNavigation(onPan: (axis: IntegratedViewportAxis, fraction: number) => void, onDrag: (xFraction: number, yFraction: number) => void): IntegratedPlotNavigation {
  const svgRef = useRef<SVGSVGElement>(null);
  const pointerDrag = useRef<PointerDrag | null>(null);
  const spacePressed = useRef(false);
  const pointerInside = useRef(false);
  const [panReady, setPanReady] = useState(false);
  const [dragging, setDragging] = useState(false);

  const cancelDrag = useCallback(() => {
    const drag = pointerDrag.current;
    pointerDrag.current = null;
    if (!drag) return;
    const svg = svgRef.current;
    if (svg?.hasPointerCapture?.(drag.pointerId)) svg.releasePointerCapture(drag.pointerId);
    setDragging(false);
  }, []);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const reset = (): void => {
      spacePressed.current = false; setPanReady(false); cancelDrag();
    };
    const keyDown = (event: KeyboardEvent): void => {
      if ((event.code !== 'Space' && event.key !== ' ') || event.altKey || event.ctrlKey || event.metaKey || event.isComposing
        || svg.closest('[aria-hidden="true"], [inert]')) return;
      const target = event.target instanceof Element ? event.target : null;
      const isControl = target?.closest('input, textarea, select, button, [contenteditable]:not([contenteditable="false"]), [role="button"], [role="slider"]');
      spacePressed.current = true; setPanReady(true);
      if (!isControl && (pointerInside.current || document.activeElement === svg || pointerDrag.current)) event.preventDefault();
    };
    const keyUp = (event: KeyboardEvent): void => {
      if (event.code !== 'Space' && event.key !== ' ') return;
      if (pointerDrag.current) event.preventDefault();
      reset();
    };
    const visibilityChanged = (): void => { if (document.hidden) reset(); };
    const enter = (): void => { pointerInside.current = true; };
    const leave = (): void => { pointerInside.current = false; };
    const wheel = (event: WheelEvent): void => {
      if (event.ctrlKey || event.metaKey || pointerDrag.current) return;
      const delta = event.shiftKey ? event.deltaY || event.deltaX : event.deltaY;
      if (!delta) return;
      event.preventDefault(); event.stopPropagation();
      const box = svg.getBoundingClientRect();
      const pixels = event.shiftKey ? box.width * (geometry.width - geometry.left - geometry.right) / geometry.width
        : box.height * (geometry.height - geometry.top - geometry.bottom) / geometry.height;
      const fraction = integratedWheelPan(delta, event.deltaMode, pixels);
      onPan(event.shiftKey ? 'x' : 'y', event.shiftKey ? fraction : -fraction);
    };
    svg.addEventListener('wheel', wheel, { passive: false });
    svg.addEventListener('pointerenter', enter); svg.addEventListener('pointerleave', leave);
    window.addEventListener('keydown', keyDown); window.addEventListener('keyup', keyUp); window.addEventListener('blur', reset);
    document.addEventListener('visibilitychange', visibilityChanged);
    return () => {
      svg.removeEventListener('wheel', wheel);
      svg.removeEventListener('pointerenter', enter); svg.removeEventListener('pointerleave', leave);
      window.removeEventListener('keydown', keyDown); window.removeEventListener('keyup', keyUp); window.removeEventListener('blur', reset);
      document.removeEventListener('visibilitychange', visibilityChanged);
      reset(); pointerInside.current = false;
    };
  }, [cancelDrag, onPan]);

  return { svgRef, panReady, dragging, cancelDrag,
    beginDrag: event => {
      if (pointerDrag.current || event.isPrimary === false || event.button !== 0 || (event.pointerType !== 'touch' && !spacePressed.current)) return false;
      event.preventDefault(); event.stopPropagation();
      event.currentTarget.focus({ preventScroll: true });
      pointerDrag.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
      event.currentTarget.setPointerCapture?.(event.pointerId);
      setDragging(true);
      return true;
    },
    moveDrag: event => {
      const drag = pointerDrag.current;
      if (!drag || event.pointerId !== drag.pointerId) return false;
      if (event.pointerType !== 'touch' && (event.buttons & 1) === 0) { cancelDrag(); return false; }
      event.preventDefault(); event.stopPropagation();
      const box = event.currentTarget.getBoundingClientRect();
      const fractions = integratedDragPan(event.clientX - drag.x, event.clientY - drag.y,
        box.width * (geometry.width - geometry.left - geometry.right) / geometry.width,
        box.height * (geometry.height - geometry.top - geometry.bottom) / geometry.height);
      pointerDrag.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
      onDrag(fractions.xFraction, fractions.yFraction);
      return true;
    },
    endDrag: event => { if (event.pointerId === pointerDrag.current?.pointerId) cancelDrag(); },
  };
}
