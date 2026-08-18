import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GET, POST } from './route';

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

  it('streams visualization chunk bytes and validation headers without JSON conversion', async () => {
    const chunk = new Uint8Array([1, 2, 3, 4]);
    vi.mocked(global.fetch).mockResolvedValue(new Response(
      Uint8Array.from(chunk).buffer,
      {
        status: 200,
        headers: {
          'Content-Type': 'application/octet-stream',
          'Content-Length': String(chunk.byteLength),
          'Content-Encoding': 'gzip',
          'Content-Range': 'bytes 0-3/4',
          'X-Content-Version': 'version-1',
          'X-Chunk-Number': '1',
          'X-Total-Chunks': '1',
        },
      },
    ));
    const request = new NextRequest(
      'http://localhost:3000/api/v1/results/result-1/fields/phase/timesteps/7/content/1?content_version=version-1',
      { method: 'GET', headers: { Authorization: 'Bearer test-token' } },
    );

    const response = await GET(request);

    expect(global.fetch).toHaveBeenCalledWith(
      'https://api.example.com/api/v1/results/result-1/fields/phase/timesteps/7/content/1?content_version=version-1',
      expect.objectContaining({ method: 'GET', body: undefined }),
    );
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(chunk);
    expect(response.headers.get('Content-Type')).toBe('application/octet-stream');
    expect(response.headers.get('Content-Range')).toBe('bytes 0-3/4');
    expect(response.headers.get('X-Content-Version')).toBe('version-1');
    expect(response.headers.get('X-Chunk-Number')).toBe('1');
    expect(response.headers.get('X-Total-Chunks')).toBe('1');
    expect(response.headers.has('Content-Length')).toBe(false);
    expect(response.headers.has('Content-Encoding')).toBe(false);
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
