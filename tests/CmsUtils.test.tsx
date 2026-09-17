import { afterEach, describe, expect, it, vi } from 'vitest';
import { getCmsHtmlText, getCmsMediaUrl } from '@/lib/cmsUtils';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('getCmsHtmlText', () => {
  it('extracts text without attaching CMS image markup to the active document', () => {
    const createElement = vi.spyOn(document, 'createElement');

    expect(getCmsHtmlText(
      '<p>Research &amp; News</p><img src="/api/v1/cms/assets/127/content" alt="">',
    )).toBe('Research & News');
    expect(createElement).not.toHaveBeenCalled();
    expect(document.querySelector('img[src*="/api/v1/cms/assets/"]')).toBeNull();
  });

  it('uses a text-only fallback when DOMParser is unavailable', () => {
    vi.stubGlobal('DOMParser', undefined);

    expect(getCmsHtmlText(
      '<style>.hidden { display: none; }</style><p>CMSL&nbsp;&amp;&nbsp;PFM</p><script>alert(1)</script>',
    )).toBe('CMSL & PFM');
  });
});

describe('getCmsMediaUrl', () => {
  it('uses the CMS asset content route before a legacy URL field', () => {
    expect(getCmsMediaUrl(
      { image_asset_id: 42, imageUrl: '/images/legacy-paper.png' },
      'imageUrl',
      'image_asset_id',
    )).toContain('/api/v1/cms/assets/42/content');
  });
});
