import thumbnails from './homePaperThumbnails.json';
import { getPfmApiBaseUrl } from './apiClient';

export interface HomePaperThumbnail {
  sourceUrl: string;
  variants: { src: string; width: number; height: number; bytes: number }[];
}

/** Match the full CMS origin and asset identity; unknown or replaced assets keep their CMS URL. */
export function getHomePaperThumbnail(sourceUrl: string): HomePaperThumbnail | undefined {
  try {
    const url = new URL(sourceUrl, getPfmApiBaseUrl() || undefined);
    return thumbnails.find(thumbnail => thumbnail.sourceUrl === url.href);
  } catch {
    return undefined;
  }
}
