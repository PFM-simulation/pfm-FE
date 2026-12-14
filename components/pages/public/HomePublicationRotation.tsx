'use client';

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import Link from 'next/link';
import { Pause, Play } from 'lucide-react';
import { CmsImage } from '@/components/cms/CmsImage';
import type { HomePublication } from '@/lib/homePublications';

const STEP_INTERVAL_MS = 4000;
const STEP_DURATION_MS = 1200;
/** Largest number of cards visible at once (lg). The first cards are repeated this many times after the last one. */
const MAX_VISIBLE = 4;
const FALLBACK_IMAGE = '/images/logo.png';

function summarize(text: string, length: number): string {
  return text.length > length ? `${text.substring(0, length).trimEnd()}…` : text;
}

interface HomePublicationRotationProps {
  publications: readonly HomePublication[];
}

/**
 * Shows 4 (lg) / 2 (sm) / 1 card(s) and slides one card at a time so the next publication enters from the right.
 * After the last publication the first one follows, so the rotation never ends.
 * It runs only while on screen. Hover or keyboard focus pauses it, and the button stops it until pressed again.
 */
export function HomePublicationRotation({ publications }: HomePublicationRotationProps) {
  const count = publications.length;
  const canRotate = count > 1;
  const [index, setIndex] = useState(0);
  const [animate, setAnimate] = useState(true);
  const [isHovered, setIsHovered] = useState(false);
  const [isStopped, setIsStopped] = useState(false);
  const [isInView, setIsInView] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  // Rotate only while the section is on screen, so visitors always start from the first publications.
  const isPaused = isHovered || isStopped || !isInView;

  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof IntersectionObserver === 'undefined') {
      setIsInView(true);
      return undefined;
    }
    const observer = new IntersectionObserver(([entry]) => setIsInView(entry.isIntersecting), { threshold: 0.3 });
    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  // Cards after the last publication repeat the first ones, so the view is never empty while sliding to the clone.
  const loop = canRotate
    ? [...publications, ...publications.slice(0, Math.min(MAX_VISIBLE, count))]
    : [...publications];

  useEffect(() => {
    if (!canRotate || isPaused) return undefined;
    const timer = window.setInterval(() => {
      setAnimate(true);
      setIndex((current) => current + 1);
    }, STEP_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [canRotate, isPaused]);

  // A clone after the last card looks identical to the original, so jump back to it without a transition.
  const handleTransitionEnd = useCallback(() => {
    if (index < count) return;
    setAnimate(false);
    setIndex((current) => current % count);
  }, [count, index]);

  useEffect(() => {
    if (animate) return undefined;
    // Re-enable the transition after the jump has been painted.
    const frame = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => setAnimate(true));
    });
    return () => window.cancelAnimationFrame(frame);
  }, [animate]);

  if (count === 0) return null;

  const trackStyle: CSSProperties = {
    transform: `translateX(calc(${-index} * 100% / var(--home-publication-visible)))`,
    transition: animate ? `transform ${STEP_DURATION_MS}ms cubic-bezier(0.45, 0, 0.25, 1)` : 'none',
  };

  return (
    <div
      ref={rootRef}
      role="region"
      aria-roledescription="carousel"
      aria-label="Recent publications"
      className="relative [--home-publication-visible:1] sm:[--home-publication-visible:2] lg:[--home-publication-visible:4]"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onFocusCapture={() => setIsHovered(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setIsHovered(false);
      }}
    >
      <div className="-mx-3 overflow-hidden">
        <div
          ref={trackRef}
          className="flex"
          style={trackStyle}
          onTransitionEnd={(event) => {
            if (event.target === trackRef.current) handleTransitionEnd();
          }}
        >
          {loop.map((item, position) => {
            const isClone = position >= count;
            return (
              <div
                key={`${item.id}-${position}`}
                className="shrink-0 grow-0 basis-[calc(100%/var(--home-publication-visible))] px-3"
                aria-hidden={isClone || undefined}
                ref={(element) => {
                  // Clones are only visual; keep them out of the tab order and the accessibility tree.
                  element?.toggleAttribute('inert', isClone);
                }}
              >
                <Link
                  href="/publications"
                  className="group flex h-full flex-col rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  <div className="relative mb-4 aspect-[4/3] overflow-hidden rounded-sm border border-border bg-white">
                    <CmsImage
                      src={item.image ?? FALLBACK_IMAGE}
                      alt={item.title}
                      fill
                      sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
                      className={item.image ? 'object-cover object-top' : 'object-contain p-10'}
                    />
                  </div>
                  <p className="mb-1.5 text-xs text-muted-foreground">
                    {[item.journal, item.year].filter(Boolean).join(' · ')}
                  </p>
                  <h3 className="mb-2 line-clamp-2 text-base font-semibold leading-snug text-foreground underline-offset-4 group-hover:underline">
                    {item.title}
                  </h3>
                  <p className="line-clamp-3 text-sm leading-relaxed text-muted-foreground">
                    {summarize(item.abstract, 120)}
                  </p>
                </Link>
              </div>
            );
          })}
        </div>
      </div>

      {canRotate && (
        <div className="mt-6 flex items-center justify-between text-xs text-muted-foreground">
          <button
            type="button"
            onClick={() => setIsStopped((stopped) => !stopped)}
            aria-pressed={isStopped}
            aria-label={isStopped ? 'Start publication rotation' : 'Stop publication rotation'}
            className="flex min-h-11 items-center gap-1.5 rounded-sm px-1 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {isStopped ? <Play className="h-3.5 w-3.5" aria-hidden="true" /> : <Pause className="h-3.5 w-3.5" aria-hidden="true" />}
            {isStopped ? 'Play' : 'Pause'}
          </button>
          <span className="tabular-nums" aria-live="off">
            {(index % count) + 1} / {count}
          </span>
        </div>
      )}
    </div>
  );
}
