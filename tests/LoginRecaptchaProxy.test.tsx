// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { POST } from '@/app/api/v1/[...path]/route';

const loginUrl = 'https://cmsl.example.test/api/v1/auth/login';

function request(recaptchaToken?: string) {
  return new NextRequest(loginUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId: 'person', password: 'password', recaptchaToken }),
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('login reCAPTCHA proxy', () => {
  it('rejects a login without a CAPTCHA token before contacting the backend', async () => {
    vi.stubEnv('NEXT_PUBLIC_PFM_API_URL', 'https://api.example.test');
    vi.stubEnv('RECAPTCHA_SECRET_KEY', 'test-secret');
    const upstream = vi.fn();
    vi.stubGlobal('fetch', upstream);

    const result = await POST(request());
    expect(result.status).toBe(400);
    expect((await result.json()).error.code).toBe('RECAPTCHA_REQUIRED');
    expect(upstream).not.toHaveBeenCalled();
  });

  it('fails closed when the server secret is missing', async () => {
    vi.stubEnv('NEXT_PUBLIC_PFM_API_URL', 'https://api.example.test');
    vi.stubEnv('RECAPTCHA_SECRET_KEY', '');
    const upstream = vi.fn();
    vi.stubGlobal('fetch', upstream);

    const result = await POST(request('challenge-token'));
    expect(result.status).toBe(503);
    expect((await result.json()).error.code).toBe('RECAPTCHA_CONFIGURATION_ERROR');
    expect(upstream).not.toHaveBeenCalled();
  });

  it('rejects a token verified for a different hostname', async () => {
    vi.stubEnv('NEXT_PUBLIC_PFM_API_URL', 'https://api.example.test');
    vi.stubEnv('RECAPTCHA_SECRET_KEY', 'test-secret');
    const upstream = vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true, hostname: 'other.example.test' })));
    vi.stubGlobal('fetch', upstream);

    const result = await POST(request('challenge-token'));
    expect(result.status).toBe(403);
    expect((await result.json()).error.code).toBe('RECAPTCHA_FAILED');
    expect(upstream).toHaveBeenCalledOnce();
  });

  it('verifies once and strips the token before forwarding credentials', async () => {
    vi.stubEnv('NEXT_PUBLIC_PFM_API_URL', 'https://api.example.test');
    vi.stubEnv('RECAPTCHA_SECRET_KEY', 'test-secret');
    const upstream = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true, hostname: 'cmsl.example.test' })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ accessToken: 'access' }), { headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', upstream);

    const result = await POST(request('challenge-token'));
    expect(result.status).toBe(200);
    expect(upstream).toHaveBeenCalledTimes(2);
    expect(upstream.mock.calls[0][0]).toBe('https://www.google.com/recaptcha/api/siteverify');
    expect(upstream.mock.calls[0][1].body.get('secret')).toBe('test-secret');
    expect(upstream.mock.calls[1][0]).toBe('https://api.example.test/api/v1/auth/login');
    expect(JSON.parse(upstream.mock.calls[1][1].body)).toEqual({ userId: 'person', password: 'password' });
    expect(await result.json()).toEqual({ accessToken: 'access' });
  });
});
