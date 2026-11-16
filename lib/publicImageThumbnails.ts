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
