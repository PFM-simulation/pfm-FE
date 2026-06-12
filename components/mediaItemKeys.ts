export interface MediaItemKeySource {
  url: string;
  type?: 'image' | 'video';
  alt?: string;
}

export function getMediaItemKey(item: MediaItemKeySource, index: number) {
  const type = item.type || 'image';
  const url = item.url.trim();
  if (url) return `${type}:${url}`;

  const alt = item.alt?.trim();
  if (alt) return `${type}:${alt}`;

  return `media:${index}`;
}
