import { describe, expect, it } from 'vitest';
import nextConfig from '../next.config';

describe('Lab Meeting upload rewrite', () => {
  it('sends uploads directly to the configured API server', async () => {
    const previousUrl = process.env.NEXT_PUBLIC_PFM_API_URL;
    process.env.NEXT_PUBLIC_PFM_API_URL = 'https://api.example.test/api/v1';
    try {
      const rewrites = await nextConfig.rewrites?.();
      expect(rewrites).toMatchObject({
        beforeFiles: expect.arrayContaining([{
          source: '/api/v1/lab-meetings/files',
          destination: 'https://api.example.test/api/v1/lab-meetings/files',
        }]),
      });
    } finally {
      if (previousUrl === undefined) {
        delete process.env.NEXT_PUBLIC_PFM_API_URL;
      } else {
        process.env.NEXT_PUBLIC_PFM_API_URL = previousUrl;
      }
    }
  });
});
