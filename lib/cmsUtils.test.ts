import { afterEach, describe, expect, it } from 'vitest';

import { resolveCmsAssetUrl, resolveCmsHtmlAssetUrls } from './cmsUtils';

describe('cmsUtils asset URL resolution', () => {
  const originalApiUrl = process.env.NEXT_PUBLIC_PFM_API_URL;
  const originalLegacyApiUrl = process.env.NEXT_PUBLIC_PFM_LLM_URL;

  afterEach(() => {
    if (originalApiUrl === undefined) {
      delete process.env.NEXT_PUBLIC_PFM_API_URL;
    } else {
      process.env.NEXT_PUBLIC_PFM_API_URL = originalApiUrl;
    }
    if (originalLegacyApiUrl === undefined) {
      delete process.env.NEXT_PUBLIC_PFM_LLM_URL;
    } else {
      process.env.NEXT_PUBLIC_PFM_LLM_URL = originalLegacyApiUrl;
    }
  });

  it('resolves backend-relative CMS asset URLs with the configured API origin', () => {
    process.env.NEXT_PUBLIC_PFM_API_URL = 'http://localhost:8000/';
    process.env.NEXT_PUBLIC_PFM_LLM_URL = '';

    expect(resolveCmsAssetUrl('/uploads/cms/image.png')).toBe('http://localhost:8000/uploads/cms/image.png');
    expect(resolveCmsHtmlAssetUrls('<p><img src="/media/cms/a.png" /></p>'))
      .toBe('<p><img src="http://localhost:8000/media/cms/a.png" /></p>');
  });

  it('preserves absolute URLs and frontend-local paths', () => {
    process.env.NEXT_PUBLIC_PFM_API_URL = 'http://localhost:8000';

    expect(resolveCmsAssetUrl('https://cdn.example.com/image.png')).toBe('https://cdn.example.com/image.png');
    expect(resolveCmsAssetUrl('/images/local.png')).toBe('/images/local.png');
  });
});
