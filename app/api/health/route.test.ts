import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from './route';

describe('Lab health same-origin proxy', () => {
  beforeEach(() => {
    vi.stubEnv('PFM_HEALTH_CHECK_URL', 'https://lab.cmsl-kookmin.com/health');
    global.fetch = vi.fn();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('forwards a successful JSON health response without caching it', async () => {
    const payload = {
      status: 'healthy',
      service: 'PFM Simulation Gateway',
      timestamp: 1_786_328_289,
    };
    vi.mocked(global.fetch).mockResolvedValue(new Response(JSON.stringify(payload), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }));

    const response = await GET();

    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(global.fetch).toHaveBeenCalledWith(
      'https://lab.cmsl-kookmin.com/health',
      expect.objectContaining({ method: 'GET', cache: 'no-store' }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    await expect(response.json()).resolves.toEqual(payload);
  });

  it('returns a gateway error when the health endpoint does not respond', async () => {
    vi.mocked(global.fetch).mockRejectedValue(new TypeError('network unavailable'));

    const response = await GET();

    expect(response.status).toBe(502);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: 'HEALTH_CHECK_FAILED' },
    });
  });

  it('rejects a response that is not a JSON object', async () => {
    vi.mocked(global.fetch).mockResolvedValue(new Response('not-json', { status: 200 }));

    const response = await GET();

    expect(response.status).toBe(502);
  });
});
