export interface MediaItemKeySource {
  url?: string | null;
  type?: 'image' | 'video' | null;
  alt?: string | null;
}

export function getMediaItemKey(item: MediaItemKeySource, index: number) {
  const type = item.type || 'image';
  const url = typeof item.url === 'string' ? item.url.trim() : '';
  if (url) return `${type}:${url}`;

  const alt = typeof item.alt === 'string' ? item.alt.trim() : '';
  if (alt) return `${type}:${alt}`;

  return `media:${index}`;
}
