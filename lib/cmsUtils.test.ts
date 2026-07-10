import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  formatCmsAssetIdList,
  getFirstCmsHtmlImageUrl,
  getCmsMediaUrl,
  parseCmsAssetIdList,
  resolveCmsAssetContentUrl,
  resolveCmsAssetContentUrls,
  resolveCmsAssetUrl,
  resolveCmsHtmlAssetUrls,
  stripUnsafeCmsHtmlImages,
} from './cmsUtils';

describe('cmsUtils asset URL resolution', () => {
  const originalApiUrl = process.env.NEXT_PUBLIC_PFM_API_URL;
  const originalApiBaseUrl = process.env.NEXT_PUBLIC_PFM_API_BASE_URL;
  const originalLegacyApiUrl = process.env.NEXT_PUBLIC_PFM_LLM_URL;

  afterEach(() => {
    vi.unstubAllGlobals();

    if (originalApiUrl === undefined) {
      delete process.env.NEXT_PUBLIC_PFM_API_URL;
    } else {
      process.env.NEXT_PUBLIC_PFM_API_URL = originalApiUrl;
    }
    if (originalApiBaseUrl === undefined) {
      delete process.env.NEXT_PUBLIC_PFM_API_BASE_URL;
    } else {
      process.env.NEXT_PUBLIC_PFM_API_BASE_URL = originalApiBaseUrl;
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

  it('resolves CMS asset ids to public asset content URLs', () => {
    process.env.NEXT_PUBLIC_PFM_API_URL = 'http://localhost:8000';
    process.env.NEXT_PUBLIC_PFM_API_BASE_URL = '';

    expect(resolveCmsAssetContentUrl(12)).toBe('http://localhost:8000/api/v1/cms/assets/12/content');
    expect(resolveCmsAssetContentUrl('13')).toBe('http://localhost:8000/api/v1/cms/assets/13/content');
    expect(resolveCmsAssetContentUrl('not-an-id')).toBe('');
  });

  it('uses the migration guide API base URL env name for CMS asset ids', () => {
    process.env.NEXT_PUBLIC_PFM_API_URL = '';
    process.env.NEXT_PUBLIC_PFM_API_BASE_URL = 'http://localhost:1557/';
    process.env.NEXT_PUBLIC_PFM_LLM_URL = '';

    expect(resolveCmsAssetContentUrl(14)).toBe('http://localhost:1557/api/v1/cms/assets/14/content');
  });

  it('prefers CMS asset ids over legacy URL fields for media records', () => {
    process.env.NEXT_PUBLIC_PFM_API_URL = 'http://localhost:8000';
    process.env.NEXT_PUBLIC_PFM_API_BASE_URL = '';

    expect(getCmsMediaUrl({
      thumbnail_url: 'https://legacy.example.com/image.jpg',
      thumbnail_asset_id: 7,
    }, 'thumbnail_url', 'thumbnail_asset_id')).toBe('http://localhost:8000/api/v1/cms/assets/7/content');

    expect(getCmsMediaUrl({
      thumbnail_url: '/media/gallery/image.jpg',
    }, 'thumbnail_url', 'thumbnail_asset_id')).toBe('http://localhost:8000/media/gallery/image.jpg');
  });

  it('extracts the first image from CMS HTML content for preview images', () => {
    process.env.NEXT_PUBLIC_PFM_API_URL = 'http://localhost:8000';
    process.env.NEXT_PUBLIC_PFM_API_BASE_URL = '';

    expect(getFirstCmsHtmlImageUrl(
      '<p>Gallery</p><img alt="first" src="/media/gallery/first.jpg" /><img src="/media/gallery/second.jpg" />',
    )).toBe('http://localhost:8000/media/gallery/first.jpg');
    expect(getFirstCmsHtmlImageUrl('<p><img src="data:image/png;base64,abc" /></p>'))
      .toBe('data:image/png;base64,abc');
    expect(getFirstCmsHtmlImageUrl('<p>No image</p>')).toBe('');
  });

  it('does not treat lazy-load data-src attributes as CMS HTML preview image sources without DOMParser', () => {
    process.env.NEXT_PUBLIC_PFM_API_URL = 'http://localhost:8000';
    process.env.NEXT_PUBLIC_PFM_API_BASE_URL = '';
    vi.stubGlobal('DOMParser', undefined);

    expect(getFirstCmsHtmlImageUrl(
      '<p>Gallery</p><img data-src="/media/gallery/lazy.jpg" src="/media/gallery/actual.jpg" />',
    )).toBe('http://localhost:8000/media/gallery/actual.jpg');
  });

  it('strips browser-local pasted images while preserving CMS asset images', () => {
    const result = stripUnsafeCmsHtmlImages(
      [
        '<p>Before</p>',
        '<img src="data:image/png;base64,abc" />',
        '<img src="blob:http://localhost/image" />',
        '<img src="file:///C:/Users/user/Pictures/a.png" />',
        '<img src="/api/v1/cms/assets/1/content" />',
        '<p>After</p>',
      ].join(''),
    );

    expect(result).not.toContain('data:image');
    expect(result).not.toContain('blob:');
    expect(result).not.toContain('file:///');
    expect(result).toContain('/api/v1/cms/assets/1/content');
  });

  it('parses and resolves CMS asset id lists for attachments', () => {
    process.env.NEXT_PUBLIC_PFM_API_URL = 'http://localhost:8000';

    expect(parseCmsAssetIdList('12\n13, 14')).toEqual([12, 13, 14]);
    expect(parseCmsAssetIdList(['15', 16])).toEqual([15, 16]);
    expect(parseCmsAssetIdList('12\nnot-id')).toBeNull();
    expect(formatCmsAssetIdList(['15', 16])).toBe('15\n16');
    expect(resolveCmsAssetContentUrls('12\n13')).toEqual([
      'http://localhost:8000/api/v1/cms/assets/12/content',
      'http://localhost:8000/api/v1/cms/assets/13/content',
    ]);
  });
});
