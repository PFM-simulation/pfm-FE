'use client';

import { useEffect, useState } from 'react';

export const MOBILE_WORKBENCH_MEDIA_QUERY = '(max-width: 767px), (max-width: 932px) and (max-height: 536px) and (orientation: landscape)';

/**
 * Matches the phone presentation used by the workbench bottom navigation and
 * short landscape viewer layout.
 */
export function useMobileWorkbenchPresentation(): boolean | undefined {
  const [isMobilePresentation, setIsMobilePresentation] = useState<boolean | undefined>(undefined);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;

    const mediaQuery = window.matchMedia(MOBILE_WORKBENCH_MEDIA_QUERY);
    const syncMobilePresentation = (matches: boolean) => setIsMobilePresentation(matches);
    const handleMediaChange = (event: MediaQueryListEvent) => syncMobilePresentation(event.matches);

    syncMobilePresentation(mediaQuery.matches);
    mediaQuery.addEventListener('change', handleMediaChange);
    return () => mediaQuery.removeEventListener('change', handleMediaChange);
  }, []);

  return isMobilePresentation;
}
