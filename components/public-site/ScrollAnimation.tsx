'use client';

import React, { useEffect, useRef } from 'react';
import { REDUCED_MOTION_MEDIA_QUERY, usePrefersReducedMotion } from '@/hooks/use-prefers-reduced-motion';

interface ScrollAnimationProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}

export function ScrollAnimation({ children, className = '', delay = 0 }: ScrollAnimationProps) {
  const ref = useRef<HTMLDivElement>(null);
  const hasRevealed = useRef(false);
  const animationRef = useRef<Animation | null>(null);
  const prefersReducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    const element = ref.current;
    if (!element || hasRevealed.current) return;
    if (prefersReducedMotion || window.matchMedia?.(REDUCED_MOTION_MEDIA_QUERY).matches
      || typeof IntersectionObserver === 'undefined' || typeof element.animate !== 'function') return;

    // The content stays readable in SSR and without animation/observer support.
    // A zero threshold also reveals sections taller than the viewport immediately.
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting || hasRevealed.current) return;
        hasRevealed.current = true;
        observer.disconnect();
        if (element.contains(document.activeElement)) return;

        const isCompact = window.matchMedia?.('(max-width: 767px), (max-width: 932px) and (max-height: 536px)').matches;
        animationRef.current = element.animate([
          { opacity: 0.55, transform: `translateY(${isCompact ? 6 : 12}px)` },
          { opacity: 1, transform: 'none' },
        ], {
          duration: isCompact ? 280 : 420,
          delay: Math.min(Math.max(delay, 0), isCompact ? 80 : 160),
          easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
          fill: 'backwards',
        });
      },
      { threshold: 0 },
    );
    observer.observe(element);

    return () => {
      observer.disconnect();
      animationRef.current?.cancel();
    };
  }, [delay, prefersReducedMotion]);

  return (
    <div
      ref={ref}
      className={className}
      data-public-reveal="true"
      onFocusCapture={() => {
        hasRevealed.current = true;
        animationRef.current?.cancel();
      }}
    >
      {children}
    </div>
  );
}
