import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getHomePaperThumbnail } from '@/lib/homePaperThumbnails';
import { useHomePaperThumbnail } from '@/components/public-site/useHomePaperThumbnail';
import manifest from '@/lib/homePaperThumbnails.json';

afterEach(() => vi.unstubAllEnvs());

describe('Home paper thumbnails', () => {
  const source = manifest[0].sourceUrl;

  it('matches a verified CMS origin and asset while preserving unknown sources', () => {
    expect(getHomePaperThumbnail(source)?.variants.length).toBeGreaterThan(1);
    expect(getHomePaperThumbnail(source.replace('pfm.cmsl-kookmin.com', 'unverified.example'))).toBeUndefined();
    expect(getHomePaperThumbnail(source.replace(/\/assets\/\d+\//, '/assets/999999/'))).toBeUndefined();
    expect(getHomePaperThumbnail(source + '?revision=new')).toBeUndefined();
    expect(getHomePaperThumbnail('')).toBeUndefined();
  });

  it('resolves relative CMS URLs only against the configured environment', () => {
    vi.stubEnv('NEXT_PUBLIC_PFM_API_URL', 'https://pfm.cmsl-kookmin.com');
    expect(getHomePaperThumbnail(new URL(source).pathname)?.sourceUrl).toBe(source);
    vi.stubEnv('NEXT_PUBLIC_PFM_API_URL', 'https://other.example');
    expect(getHomePaperThumbnail(new URL(source).pathname)).toBeUndefined();
  });

  it('removes the entire srcset on failure and selects thumbnails again for the next paper', () => {
    const { result, rerender } = renderHook(({ url }) => useHomePaperThumbnail(url), { initialProps: { url: source } });
    expect(result.current.src).toMatch(/^\/images\/(?:thumbnails|home-papers)\//);
    expect(result.current.srcSet).toContain('160w');
    act(() => result.current.onError());
    expect(result.current.src).toBe(source);
    expect(result.current.srcSet).toBeUndefined();
    act(() => result.current.onError());
    expect(result.current.src).toBe(source);
    rerender({ url: manifest[1].sourceUrl });
    expect(result.current.srcSet).toBeDefined();
    rerender({ url: 'https://example.org/new-paper.jpg' });
    expect(result.current.src).toBe('https://example.org/new-paper.jpg');
    expect(result.current.srcSet).toBeUndefined();
  });
});
