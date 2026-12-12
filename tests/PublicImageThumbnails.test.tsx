import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { CmsImage } from '@/components/cms/CmsImage';
import { CmsHtml } from '@/components/cms/CmsHtml';
import { getPublicImageCanvasUrls, getPublicImageThumbnail, getPublicImageTextureUrl } from '@/lib/publicImageThumbnails';
import { resolvePublicCmsHtmlImages } from '@/lib/publicCmsHtmlImages';
import { resolveCmsHtmlAssetUrls } from '@/lib/cmsUtils';

const source = 'https://pfm.cmsl-kookmin.com/api/v1/cms/assets/173/content';
beforeEach(() => vi.stubEnv('NEXT_PUBLIC_PFM_API_URL', 'https://pfm.cmsl-kookmin.com'));
afterEach(() => { cleanup(); vi.unstubAllEnvs(); });

describe('Shared public image readers', () => {
  it('keeps environment identities separate and does not turn private or new files into public assets', () => {
    const production = getPublicImageThumbnail(source);
    const development = getPublicImageThumbnail(source.replace('://pfm.', '://dev-pfm.'));
    expect(production).toBeDefined();
    expect(development).toBeDefined();
    expect(production?.variants[0].src).not.toBe(development?.variants[0].src);
    for (const url of ['blob:private', 'data:image/png;base64,a', '/api/v1/feedback-forms/private/files/x',
      source.replace('/173/', '/999999/'), source + '?revision=changed']) {
      expect(getPublicImageThumbnail(url)).toBeUndefined();
    }
  });

  it('serves local logos and bounded canvas textures through the same registry', () => {
    expect(getPublicImageThumbnail('/images/logo1-removebg.png')).toBeDefined();
    const expected = getPublicImageThumbnail(source)!.variants.find(item => item.width >= 512)!;
    expect(getPublicImageTextureUrl(source, 512)).toBe(expected.src);
    expect(getPublicImageTextureUrl('blob:private', 512)).toBe('blob:private');
  });

  it('loads unindexed CMS canvas assets through the site proxy without rewriting other sources', () => {
    const newAsset = 'https://pfm.cmsl-kookmin.com/api/v1/cms/assets/217/content';
    expect(getPublicImageTextureUrl(newAsset, 512)).toBe(newAsset);
    expect(getPublicImageCanvasUrls(newAsset, 512)).toEqual({
      firstUrl: '/api/v1/cms/assets/217/content', originalUrl: '/api/v1/cms/assets/217/content',
    });
    expect(getPublicImageCanvasUrls('/api/v1/cms/assets/217/content?size=original', 512))
      .toEqual({ firstUrl: '/api/v1/cms/assets/217/content?size=original', originalUrl: '/api/v1/cms/assets/217/content?size=original' });
    expect(getPublicImageCanvasUrls(source, 512).originalUrl).toBe('/api/v1/cms/assets/173/content');
    expect(getPublicImageCanvasUrls(source, 512).firstUrl).toContain('/images/thumbnails/');
    expect(getPublicImageCanvasUrls('https://example.com/api/v1/cms/assets/217/content', 512).firstUrl)
      .toBe('https://example.com/api/v1/cms/assets/217/content');
    expect(getPublicImageCanvasUrls('https://pfm.cmsl-kookmin.com/api/v1/chat-images/217/content', 512).firstUrl)
      .toBe('https://pfm.cmsl-kookmin.com/api/v1/chat-images/217/content');
  });

  it('preserves fill layout and alt text and restores the original without retaining a failed srcset', () => {
    render(<CmsImage src={source} alt="Research diagram" fill sizes="50vw" />);
    const image = screen.getByAltText('Research diagram');
    expect(image.getAttribute('srcset')).toContain('320w');
    expect(image.getAttribute('sizes')).toBe('50vw');
    expect(image.style.position).toBe('absolute');
    expect(image.getAttribute('loading')).toBe('lazy');
    fireEvent.error(image);
    expect(image.getAttribute('src')).toBe(source);
    expect(image.hasAttribute('srcset')).toBe(false);
    fireEvent.error(image);
    expect(image.getAttribute('src')).toBe(source);
  });

  it('uses the fixed display width and prioritizes explicitly important images', () => {
    render(<CmsImage src="/images/logo1-removebg.png" alt="Logo" width={96} height={54} priority />);
    const image = screen.getByAltText('Logo');
    expect(image.getAttribute('sizes')).toBe('96px');
    expect(image.getAttribute('loading')).toBe('eager');
    expect(image.getAttribute('fetchpriority')).toBe('high');
  });

  it('optimizes reader HTML while preserving the original download link and editor content', () => {
    const html = `<a href="${source}">Original</a><img src='${source}' alt="Diagram" width="600" class="figure">`;
    expect(resolveCmsHtmlAssetUrls(html)).toBe(html);
    const optimized = resolvePublicCmsHtmlImages(html);
    expect(optimized).toContain(`href="${source}"`);
    expect(optimized).toContain('width="600"');
    expect(optimized).toContain('class="figure"');
    expect(optimized).toContain('srcset=');
    render(<CmsHtml html={html} />);
    const image = screen.getByAltText('Diagram');
    fireEvent.error(image);
    expect(image.getAttribute('src')).toBe(source);
    expect(image.hasAttribute('srcset')).toBe(false);
    expect(image.hasAttribute('data-original-src')).toBe(false);
    fireEvent.error(image);
    expect(screen.getByRole('link').getAttribute('href')).toBe(source);
  });
});
