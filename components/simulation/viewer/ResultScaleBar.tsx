'use client';
import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import type { ResultScaleBar as ScaleBar } from '@/lib/resultScaleBar';

/** 화면 안에서 길이 표시만 이동한다. 좌표 단위와 카메라 배율은 바꾸지 않는다. */
export function ResultScaleBar({ bar, elementRef }: { bar: ScaleBar | null; elementRef?: RefObject<HTMLDivElement | null> }) {
  const localRef = useRef<HTMLDivElement | null>(null);
  const [position, setPosition] = useState({ x: 0, y: 1 });
  const [travel, setTravel] = useState({ x: 0, y: 0 });
  const drag = useRef<{ id: number; x: number; y: number; left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    const element = localRef.current;
    const parent = element?.parentElement;
    if (!element || !parent) return;
    const measure = () => setTravel({ x: Math.max(0, parent.clientWidth - element.offsetWidth - 32), y: Math.max(0, parent.clientHeight - element.offsetHeight - 32) });
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(parent); observer.observe(element);
    return () => observer.disconnect();
  }, [bar?.pixels, bar?.label]);
  const move = (left: number, top: number) => setPosition({
    x: travel.x ? Math.max(0, Math.min(1, left / travel.x)) : 0,
    y: travel.y ? Math.max(0, Math.min(1, top / travel.y)) : 0,
  });
  if (!bar) return null;
  return <div ref={element => { localRef.current = element; if (elementRef) (elementRef as { current: HTMLDivElement | null }).current = element; }}
    data-testid="result-scale-bar" data-vtk-overlay-control="scale-bar" data-coordinate-length={bar.coordinateLength}
    role="button" tabIndex={0} aria-label={`물리 길이 스케일 ${bar.label}`} title="드래그 또는 방향키로 이동 · Home으로 위치 초기화"
    style={{ left: 16 + position.x * travel.x, top: 16 + position.y * travel.y }}
    className="absolute z-20 touch-none select-none cursor-grab rounded bg-white/90 px-3 py-2 text-xs text-slate-900 shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600 active:cursor-grabbing"
    onClick={event => event.stopPropagation()} onDoubleClick={event => event.stopPropagation()}
    onPointerDown={event => {
      event.stopPropagation();
      if (event.button !== 0) return;
      drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, left: position.x * travel.x, top: position.y * travel.y };
      event.currentTarget.setPointerCapture(event.pointerId);
    }}
    onPointerMove={event => {
      event.stopPropagation();
      if (drag.current?.id !== event.pointerId) return;
      move(drag.current.left + event.clientX - drag.current.x, drag.current.top + event.clientY - drag.current.y);
    }}
    onPointerUp={event => { event.stopPropagation(); if (drag.current?.id === event.pointerId) drag.current = null; }}
    onPointerCancel={event => { event.stopPropagation(); drag.current = null; }}
    onLostPointerCapture={() => { drag.current = null; }}
    onKeyDown={event => {
      const directions: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      if (event.key === 'Home') { event.preventDefault(); event.stopPropagation(); setPosition({ x: 0, y: 1 }); return; }
      const direction = directions[event.key];
      if (!direction) return;
      event.preventDefault(); event.stopPropagation();
      const step = event.shiftKey ? 1 : 10;
      move(position.x * travel.x + direction[0] * step, position.y * travel.y + direction[1] * step);
    }}>
    <span className="mb-1 block font-medium">{bar.label}</span><svg role="presentation" width={bar.pixels + 2} height="12" viewBox={`0 0 ${bar.pixels + 2} 12`}><path d={`M1 1 V11 M1 6 H${bar.pixels + 1} M${bar.pixels + 1} 1 V11`} fill="none" stroke="currentColor" strokeWidth="2" /></svg>
  </div>;
}
