'use client';

import { resolvePublicCmsHtmlImages } from '@/lib/publicCmsHtmlImages';

/** Display CMS HTML with responsive public derivatives; image errors restore the original source once. */
export function CmsHtml({ html, className, as: Tag = 'div' }: { html: string; className?: string; as?: 'div' | 'p' }) {
  return <Tag className={className} dangerouslySetInnerHTML={{ __html: resolvePublicCmsHtmlImages(html) }}
    onErrorCapture={event => {
      const image = event.target;
      if (!(image instanceof HTMLImageElement) || !image.dataset.originalSrc) return;
      const source = image.dataset.originalSrc;
      delete image.dataset.originalSrc;
      image.removeAttribute('srcset');
      image.src = source;
    }} />;
}
