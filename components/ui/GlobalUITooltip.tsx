'use client';

import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface TooltipPosition { label: string; left: number; top: number; rightEdge?: number }

/** Delegated hints for shared controls; retains accessible names when visual hints are disabled. */
export function GlobalUITooltip({ enabled, delay }: { enabled: boolean; delay: number }) {
  const tooltipId = useId();
  const tooltipRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<TooltipPosition | null>(null);
  useLayoutEffect(() => {
    if (!position || !tooltipRef.current) return;
    const bounds = tooltipRef.current.getBoundingClientRect();
    // 오른쪽 정렬은 최대 너비가 아닌 실제 설명 너비로 버튼 끝에 맞춘다.
    const anchor = position.rightEdge === undefined ? position.left : position.rightEdge - bounds.width;
    const left = Math.max(12, Math.min(anchor, window.innerWidth - bounds.width - 12));
    const top = Math.max(12, Math.min(position.top, window.innerHeight - bounds.height - 12));
    if (left !== position.left || top !== position.top) setPosition({ ...position, left, top });
  }, [position]);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let target: HTMLElement | null = null;
    let previousDescription: string | null = null;
    let previousTitle: string | null = null;
    const hide = () => {
      clearTimeout(timer);
      if (target) {
        // React may have supplied a newer status while hovered; never replace it with our snapshot.
        if (previousTitle !== null && !target.hasAttribute('title')) target.setAttribute('title', previousTitle);
        if (previousDescription === null) target.removeAttribute('aria-describedby');
        else target.setAttribute('aria-describedby', previousDescription);
      }
      target = null;
      setPosition(null);
    };
    const show = (event: Event) => {
      if (!(event.target instanceof Element)) return;
      if (typeof PointerEvent !== 'undefined' && event instanceof PointerEvent && event.pointerType === 'touch') return;
      const nextTarget = event.target.closest<HTMLElement>('[data-ui-tooltip], [title]');
      if (!nextTarget || nextTarget === target) return;
      hide();
      target = nextTarget;
      previousDescription = target.getAttribute('aria-describedby');
      previousTitle = target.getAttribute('title');
      // Native title tooltips ignore our enabled/delay settings. Restore on leave/cleanup.
      if (previousTitle !== null) target.removeAttribute('title');
      if (!enabled) return;
      timer = setTimeout(() => {
        if (!target?.isConnected) return;
        const label = target.dataset.uiTooltip ?? target.getAttribute('title') ?? previousTitle;
        if (!label) return;
        const bounds = target.getBoundingClientRect();
        target.setAttribute('aria-describedby', [previousDescription, tooltipId].filter(Boolean).join(' '));
        setPosition({ label, left: Math.max(12, Math.min(window.innerWidth - 292, bounds.left)),
          rightEdge: target.dataset.uiTooltipAlign === 'end' ? bounds.right : undefined,
          top: Math.max(12, bounds.bottom + 72 > window.innerHeight ? bounds.top - 64 : bounds.bottom + 8) });
      }, delay);
    };
    const leave = (event: Event) => {
      const related = (event as FocusEvent).relatedTarget;
      if (related instanceof Node && target?.contains(related)) return;
      hide();
    };
    const keyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') hide(); };
    document.addEventListener('pointerover', show);
    document.addEventListener('focusin', show);
    document.addEventListener('pointerout', leave);
    document.addEventListener('focusout', leave);
    document.addEventListener('keydown', keyDown);
    document.addEventListener('fullscreenchange', hide);
    window.addEventListener('scroll', hide, true);
    window.addEventListener('resize', hide);
    return () => {
      hide();
      document.removeEventListener('pointerover', show);
      document.removeEventListener('focusin', show);
      document.removeEventListener('pointerout', leave);
      document.removeEventListener('focusout', leave);
      document.removeEventListener('keydown', keyDown);
      document.removeEventListener('fullscreenchange', hide);
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('resize', hide);
    };
  }, [delay, enabled, tooltipId]);
  if (!enabled || !position) return null;
  return createPortal(<div ref={tooltipRef} id={tooltipId} role="tooltip" className="ui-tooltip" style={{ left: position.left, top: position.top }}>{position.label}</div>, document.fullscreenElement ?? document.body);
}
