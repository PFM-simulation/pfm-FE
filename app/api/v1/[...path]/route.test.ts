import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { POST } from './route';

describe('PFM API same-origin proxy', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_PFM_API_URL', 'https://api.example.com/api/v1/');
    vi.stubEnv('NEXT_PUBLIC_PFM_API_BASE_URL', '');
    vi.stubEnv('NEXT_PUBLIC_PFM_LLM_URL', 'https://llm.example.com');
    global.fetch = vi.fn();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('forwards the exact simulation execution path to the configured PFM backend', async () => {
    vi.mocked(global.fetch).mockResolvedValue(new Response(
      JSON.stringify({ jobId: 'job-1' }),
      { status: 201, headers: { 'Content-Type': 'application/json' } },
    ));
    const requestBody = { title: 'Run 1', autoVisualization: false };
    const request = new NextRequest(
      'http://localhost:3000/api/v1/simulations/sim-1/jobs',
      {
        method: 'POST',
        headers: {
          Authorization: 'Bearer test-token',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody),
      },
    );

    const response = await POST(request);

    expect(response.status).toBe(201);
    expect(global.fetch).toHaveBeenCalledTimes(1);
    const [targetUrl, requestInit] = vi.mocked(global.fetch).mock.calls[0];
    expect(targetUrl).toBe('https://api.example.com/api/v1/simulations/sim-1/jobs');
    expect(requestInit).toEqual(expect.objectContaining({ method: 'POST' }));
    expect((requestInit?.headers as Headers).get('Authorization')).toBe('Bearer test-token');
    expect(JSON.parse(new TextDecoder().decode(requestInit?.body as ArrayBuffer)))
      .toEqual(requestBody);
  });

  it('does not use the LLM worker as a fallback PFM backend', async () => {
    vi.stubEnv('NEXT_PUBLIC_PFM_API_URL', '');
    vi.stubEnv('NEXT_PUBLIC_PFM_API_BASE_URL', '');
    const request = new NextRequest(
      'http://localhost:3000/api/v1/simulations/sim-1/jobs',
      { method: 'POST', body: '{}' },
    );

    const response = await POST(request);

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: 'CONFIGURATION_ERROR' },
    });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('returns the documented retryable proxy error envelope', async () => {
    vi.mocked(global.fetch).mockRejectedValue(new TypeError('network unavailable'));
    const request = new NextRequest(
      'http://localhost:3000/api/v1/simulations/sim-1/jobs',
      { method: 'POST', body: '{}' },
    );

    const response = await POST(request);

    expect(response.status).toBe(502);
    await expect(response.json()).resolves.toEqual({
      error: {
        code: 'UPSTREAM_REQUEST_ERROR',
        message: 'PFM API request failed.',
        details: { retryable: true },
      },
    });
  });
});
