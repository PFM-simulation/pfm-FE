import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { GET } from './route';

const originalApiUrl = process.env.NEXT_PUBLIC_PFM_API_URL;
const originalApiBaseUrl = process.env.NEXT_PUBLIC_PFM_API_BASE_URL;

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
});

describe('PFM API same-origin proxy', () => {
  it('normalizes an unreachable upstream into the documented retryable error envelope', async () => {
    process.env.NEXT_PUBLIC_PFM_API_URL = 'https://backend.example.test';
    delete process.env.NEXT_PUBLIC_PFM_API_BASE_URL;
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('network unavailable')));

    const response = await GET(
      new NextRequest('http://localhost/api/v1/cms/pages/home'),
    );

    expect(response.status).toBe(502);
    await expect(response.json()).resolves.toEqual({
      error: {
        code: 'UPSTREAM_REQUEST_ERROR',
        message: 'PFM API request failed.',
        details: {
          retryable: true,
        },
      },
    });
  });
});
