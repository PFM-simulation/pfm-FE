'use client';

import { useState } from 'react';
import { getPublicImageThumbnail } from '@/lib/publicImageThumbnails';

/** Keep unknown, private, animated and newly uploaded sources intact; recover from failed static files. */
export function usePublicImageThumbnail(sourceUrl: string): {
  src: string;
  srcSet: string | undefined;
  backgroundSrc: string;
  onError: () => void;
} {
  const [failedSource, setFailedSource] = useState<string | null>(null);
  const variants = failedSource === sourceUrl ? undefined : getPublicImageThumbnail(sourceUrl)?.variants;
  return {
    src: variants?.[1]?.src ?? variants?.[0]?.src ?? sourceUrl,
    srcSet: variants?.map(item => `${item.src} ${item.width}w`).join(', '),
    backgroundSrc: variants?.[0]?.src ?? sourceUrl,
    onError: () => setFailedSource(sourceUrl),
  };
}
