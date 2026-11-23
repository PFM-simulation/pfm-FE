import { afterEach, describe, expect, it, vi } from 'vitest';

import nextConfig from '../next.config';

afterEach(() => vi.unstubAllEnvs());

describe('Lab Meeting multipart upload transport', () => {
  it('does not truncate uploaded originals at the previous rewrite buffer limit', () => {
    expect(nextConfig.experimental?.middlewareClientMaxBodySize).toBe(Number.MAX_SAFE_INTEGER);
  });
  it('rewrites only multipart upload requests around the function body limit', async () => {
    vi.stubEnv('NEXT_PUBLIC_PFM_API_URL', 'https://api.example.test/api/v1');
    const rewrites = await nextConfig.rewrites?.();
    expect(rewrites).toBeDefined();
    if (!rewrites || Array.isArray(rewrites)) throw new Error('Expected phased rewrites');

    expect(rewrites.beforeFiles).toContainEqual({
      source: '/api/v1/lab-meetings/files',
      has: [{ type: 'header', key: 'content-type', value: 'multipart/form-data.*' }],
      destination: 'https://api.example.test/api/v1/lab-meetings/files',
    });
  });
});
