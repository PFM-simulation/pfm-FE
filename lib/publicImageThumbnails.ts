import thumbnails from './publicImageThumbnails.json';
import homeThumbnails from './homePaperThumbnails.json';
import { getPfmApiBaseUrl } from './apiClient';

export interface PublicImageThumbnail {
  sourceUrl: string;
  variants: { src: string; width: number; height: number; bytes: number }[];
}

const thumbnailBySource = new Map<string, PublicImageThumbnail>(
  [...homeThumbnails, ...thumbnails].map(item => [item.sourceUrl, item]),
);

/** Full origin + asset identity avoids mixing development and production CMS records. */
export function getPublicImageThumbnail(sourceUrl: string): PublicImageThumbnail | undefined {
  if (sourceUrl.startsWith('/images/')) return thumbnailBySource.get(sourceUrl);
  try {
    return thumbnailBySource.get(new URL(sourceUrl, getPfmApiBaseUrl() || undefined).href);
  } catch {
    return undefined;
  }
}

/** Canvas textures cannot use srcset; choose a bounded derivative for their actual texture size. */
export function getPublicImageTextureUrl(sourceUrl: string, width: number): string {
  const variants = getPublicImageThumbnail(sourceUrl)?.variants;
  return variants?.find(item => item.width >= width)?.src ?? variants?.at(-1)?.src ?? sourceUrl;
}

/** Canvas image loads need the same-origin CMS proxy when no static derivative is available. */
function getPublicImageCanvasSourceUrl(sourceUrl: string): string {
  const apiBaseUrl = getPfmApiBaseUrl();
  if (!apiBaseUrl) return sourceUrl;

  try {
    const apiOrigin = new URL(apiBaseUrl).origin;
    const assetUrl = new URL(sourceUrl, apiOrigin);
    if (assetUrl.origin !== apiOrigin || !/^\/api\/v1\/cms\/assets\/[1-9]\d*\/content$/.test(assetUrl.pathname)) {
      return sourceUrl;
    }
    return `${assetUrl.pathname}${assetUrl.search}${assetUrl.hash}`;
  } catch {
    return sourceUrl;
  }
}

export function getPublicImageCanvasUrls(sourceUrl: string, width: number): { firstUrl: string; originalUrl: string } {
  const originalUrl = getPublicImageCanvasSourceUrl(sourceUrl);
  const thumbnailUrl = getPublicImageTextureUrl(sourceUrl, width);
  return { firstUrl: thumbnailUrl === sourceUrl ? originalUrl : thumbnailUrl, originalUrl };
}
