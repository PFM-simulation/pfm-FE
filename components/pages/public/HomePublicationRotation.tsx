'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import Link from 'next/link';
import { Pause, Play } from 'lucide-react';
import { CmsImage } from '@/components/cms/CmsImage';
import type { HomePublication } from '@/lib/homePublications';
import styles from './HomePublicationRotation.module.css';

/** Seconds for one card width of movement. */
const SECONDS_PER_CARD = 5;
const FALLBACK_IMAGE = '/images/logo.png';

function summarize(text: string, length: number): string {
  return text.length > length ? `${text.substring(0, length).trimEnd()}…` : text;
}

interface HomePublicationRotationProps {
  publications: readonly HomePublication[];
}

/**
 * Shows 4 (lg) / 2 (sm) / 1 card(s) and keeps the whole row drifting slowly to the right without stopping.
 * The list is rendered twice in a row; the first view shows publications 1-4 and number 10 sits next to number 1,
 * so the loop never ends and has no seam.
 * It moves only while on screen. Hover or keyboard focus pauses it, and the button stops it until pressed again.
 */
export function HomePublicationRotation({ publications }: HomePublicationRotationProps) {
  const count = publications.length;
  const canRotate = count > 1;
  const [isHovered, setIsHovered] = useState(false);
  const [isStopped, setIsStopped] = useState(false);
  const [isInView, setIsInView] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const isPaused = !canRotate || isHovered || isStopped || !isInView;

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

  if (count === 0) return null;

  // The first copy is visual only; the second copy (in view at the start) is the one assistive technology reads.
  const rows = canRotate
    ? [...publications.map((item) => ({ item, isCopy: true })), ...publications.map((item) => ({ item, isCopy: false }))]
    : publications.map((item) => ({ item, isCopy: false }));
  const trackStyle = { '--home-publication-loop': `${count * SECONDS_PER_CARD}s` } as CSSProperties;

  return (
    <div
      ref={rootRef}
      role="region"
      aria-label="Recent publications"
      className="relative [--home-publication-visible:1] sm:[--home-publication-visible:2] lg:[--home-publication-visible:4]"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onFocusCapture={() => setIsHovered(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setIsHovered(false);
      }}
    >
      <div className={`${styles.viewport} -mx-3 overflow-hidden`}>
        <div
          className={canRotate ? styles.track : 'flex'}
          style={trackStyle}
          data-paused={isPaused}
        >
          {rows.map(({ item, isCopy }, position) => (
            <div
              key={`${item.id}-${position}`}
              className={`${styles.card} px-3`}
              aria-hidden={isCopy || undefined}
              ref={(element) => {
                // Copies are only visual; keep them out of the tab order and the accessibility tree.
                element?.toggleAttribute('inert', isCopy);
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
          ))}
        </div>
      </div>

      {canRotate && (
        <div className="mt-6 flex items-center text-xs text-muted-foreground">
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
        </div>
      )}
    </div>
  );
}
