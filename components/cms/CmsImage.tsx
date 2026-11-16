'use client';

import type { CSSProperties } from 'react';
import { resolveCmsAssetUrl } from '@/lib/cmsUtils';
import { usePublicImageThumbnail } from './usePublicImageThumbnail';

interface CmsImageProps {
  src: string;
  alt: string;
  className?: string;
  fill?: boolean;
  sizes?: string;
  width?: number;
  height?: number;
  priority?: boolean;
  style?: CSSProperties;
}

export function CmsImage({
  src,
  alt,
  className,
  fill = false,
  sizes,
  width = 800,
  height = 600,
  priority = false,
  style,
}: CmsImageProps) {
  const resolvedSrc = resolveCmsAssetUrl(src);
  const image = usePublicImageThumbnail(resolvedSrc);
  if (!resolvedSrc) return null;

  return (
    // Static variants are already resized; srcset bypasses a second runtime image transformation.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={image.src}
      srcSet={image.srcSet}
      sizes={sizes ?? (fill ? '(min-width: 1024px) 33vw, 100vw' : `${width}px`)}
      onError={image.onError}
      alt={alt}
      width={fill ? undefined : width}
      height={fill ? undefined : height}
      className={className}
      style={fill ? { position: 'absolute', inset: 0, width: '100%', height: '100%', ...style } : style}
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : undefined}
      decoding="async"
    />
  );
}
