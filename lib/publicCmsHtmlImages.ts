import { resolveCmsHtmlAssetUrls } from './cmsUtils';
import { getPublicImageThumbnail } from './publicImageThumbnails';

function escapeAttribute(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Reader-only derivatives. The editor and saved CMS HTML always retain their original URLs. */
export function resolvePublicCmsHtmlImages(html: string): string {
  return resolveCmsHtmlAssetUrls(html).replace(/<img\b[^>]*>/gi, tag => {
    const match = tag.match(/\ssrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const source = match?.[1] ?? match?.[2] ?? match?.[3];
    const thumbnail = source ? getPublicImageThumbnail(source) : undefined;
    if (!source || !thumbnail) return tag;
    const variants = thumbnail.variants;
    const src = variants.find(item => item.width >= 640)?.src ?? variants.at(-1)!.src;
    const srcSet = variants.map(item => `${item.src} ${item.width}w`).join(', ');
    const attributes = tag.replace(/\s(?:src|srcset|sizes|loading|decoding|data-original-src)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/\/?\s*>$/, '');
    return `${attributes} src="${escapeAttribute(src)}" srcset="${escapeAttribute(srcSet)}" sizes="(min-width: 1280px) 1200px, 100vw" loading="lazy" decoding="async" data-original-src="${escapeAttribute(source)}">`;
  });
}
