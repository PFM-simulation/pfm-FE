'use client';

import { useState } from 'react';
import { getHomePaperThumbnail } from '@/lib/homePaperThumbnails';

/** Fall back once per failed image identity, without leaving a stale srcset on the element. */
export function useHomePaperThumbnail(sourceUrl: string): {
  src: string;
  srcSet: string | undefined;
  backgroundSrc: string;
  onError: () => void;
} {
  const [failedSource, setFailedSource] = useState<string | null>(null);
  const thumbnail = failedSource === sourceUrl ? undefined : getHomePaperThumbnail(sourceUrl);
  const variants = thumbnail?.variants;
  return {
    src: variants?.[1]?.src ?? variants?.[0]?.src ?? sourceUrl,
    srcSet: variants?.map(variant => `${variant.src} ${variant.width}w`).join(', '),
    backgroundSrc: variants?.[0]?.src ?? sourceUrl,
    onError: () => setFailedSource(sourceUrl),
  };
}
