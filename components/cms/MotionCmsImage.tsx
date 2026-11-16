'use client';

import { motion, type HTMLMotionProps } from 'framer-motion';
import { resolveCmsAssetUrl } from '@/lib/cmsUtils';
import { usePublicImageThumbnail } from './usePublicImageThumbnail';

/** Preserve motion/layout props while sharing responsive image selection and error recovery. */
export function MotionCmsImage({ src, alt, onError, ...props }: HTMLMotionProps<'img'> & { src: string; alt: string }) {
  const image = usePublicImageThumbnail(resolveCmsAssetUrl(src));
  return <motion.img loading="lazy" decoding="async" {...props} src={image.src} srcSet={image.srcSet}
    alt={alt} onError={event => { image.onError(); onError?.(event); }} />;
}
