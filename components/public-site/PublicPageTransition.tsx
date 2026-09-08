'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { REDUCED_MOTION_MEDIA_QUERY, usePrefersReducedMotion } from '@/hooks/use-prefers-reduced-motion';

/** Keep motion on public reading routes, outside editor, auth and simulation surfaces. */
function isPublicContentPath(pathname: string): boolean {
  return /^(?:\/|\/introduction|\/contact|\/publications|\/people\/(?:professor|emeritus|members|alumni)|\/research\/(?:pfm|films|biodegradable)|\/board\/(?:news|gallery)(?:\/[^/]+)?)$/.test(pathname);
}

/** Animate the existing main element without remounting pages or delaying navigation. */
export function PublicPageTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const previousPath = useRef(pathname);
  const mainRef = useRef<HTMLElement>(null);
  const prefersReducedMotion = usePrefersReducedMotion();
  const isPublicPage = isPublicContentPath(pathname);

  useEffect(() => {
    const hasNavigated = previousPath.current !== pathname;
    previousPath.current = pathname;
    const element = mainRef.current;

    if (!hasNavigated || !isPublicPage || prefersReducedMotion
      || window.matchMedia?.(REDUCED_MOTION_MEDIA_QUERY).matches
      || typeof element?.animate !== 'function') return;

    // Opacity alone preserves fixed/sticky descendants and their coordinate space.
    const animation = element.animate([{ opacity: 0.65 }, { opacity: 1 }], {
      duration: window.matchMedia?.('(max-width: 767px), (max-width: 932px) and (max-height: 536px)').matches ? 160 : 220,
      easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
    });
    return () => animation.cancel();
  }, [pathname, isPublicPage, prefersReducedMotion]);

  return <main ref={mainRef} data-public-page={isPublicPage || undefined}>{children}</main>;
}
