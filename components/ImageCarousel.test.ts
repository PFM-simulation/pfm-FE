import { describe, expect, it } from 'vitest';

import { getMediaItemKey } from './mediaItemKeys';

describe('ImageCarousel stable keys', () => {
  it('uses media type and URL before falling back to positional keys', () => {
    expect(getMediaItemKey({ url: '/media/a.png' }, 0)).toBe('image:/media/a.png');
    expect(getMediaItemKey({ url: '/media/a.mp4', type: 'video' }, 1)).toBe('video:/media/a.mp4');
    expect(getMediaItemKey({ url: '   ', alt: 'Caption' }, 2)).toBe('image:Caption');
    expect(getMediaItemKey({ url: '   ' }, 3)).toBe('media:3');
  });
});
