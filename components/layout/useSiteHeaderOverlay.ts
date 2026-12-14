'use client';

import { useEffect, type RefObject } from 'react';

const FALLBACK_HEADER_HEIGHT = 60;

/**
 * Marks a full-bleed hero that the fixed site header may overlay.
 *
 * - `html[data-site-hero='true']`: the page starts with the hero, so the header spacer is removed.
 * - `html[data-site-header-overlay='true']`: the hero is still visible below the header, so the header
 *   is drawn transparent with light text. It turns false once the hero scrolls past the header.
 *
 * `active` must turn true once the hero element is rendered (e.g. after CMS content loads).
 * Without IntersectionObserver nothing is marked and the regular solid header stays.
 */
export function useSiteHeaderOverlay(targetRef: RefObject<HTMLElement | null>, active: boolean) {
  useEffect(() => {
    const target = targetRef.current;
    if (!active || !target || typeof IntersectionObserver === 'undefined') return;

    const root = document.documentElement;
    const header = document.querySelector<HTMLElement>('[data-site-header="true"]');
    const headerHeight = header?.offsetHeight || FALLBACK_HEADER_HEIGHT;

    root.dataset.siteHero = 'true';
    root.dataset.siteHeaderOverlay = 'true';

    const observer = new IntersectionObserver(
      ([entry]) => {
        root.dataset.siteHeaderOverlay = entry.isIntersecting ? 'true' : 'false';
      },
      { rootMargin: `-${headerHeight}px 0px 0px 0px`, threshold: 0 },
    );
    observer.observe(target);

    return () => {
      observer.disconnect();
      delete root.dataset.siteHero;
      delete root.dataset.siteHeaderOverlay;
    };
  }, [active, targetRef]);
}
