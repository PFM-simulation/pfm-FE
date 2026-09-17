import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolvePublicResearchLink } from '@/lib/publicResearchLinks';
import nextConfig from '../next.config';

describe('public research navigation', () => {
  it.each([
    ['/research/casting', '/research/pfm'],
    [' /research/casting/ ', '/research/pfm'],
    ['/research/casting?from=home#details', '/research/pfm?from=home#details'],
    ['/research/casting/#details', '/research/pfm#details'],
    ['/research/pfm', '/research/pfm'],
    ['/research/films', '/research/films'],
    ['/research/biodegradable', '/research/biodegradable'],
    ['https://example.org/research/casting', 'https://example.org/research/casting'],
    ['/research/casting-other', '/research/casting-other'],
  ])('resolves %s to %s', (input, expected) => {
    expect(resolvePublicResearchLink(input)).toBe(expected);
  });

  it.each(['/research/casting', '/research/films', '/research/biodegradable'])(
    'connects CMS research destination %s to an existing public page', (path) => {
      expect(existsSync(resolve('app', `.${resolvePublicResearchLink(path)}`, 'page.tsx'))).toBe(true);
    },
  );

  it('redirects direct visits to the old research URL', async () => {
    expect(await nextConfig.redirects?.()).toContainEqual({
      source: '/research/casting',
      destination: '/research/pfm',
      permanent: true,
    });
  });
});
