import { afterEach, describe, expect, it, vi } from 'vitest';

import { extractTrameSessionId } from './labserver';

const originalNextPublicLabServerUrl = process.env.NEXT_PUBLIC_LAB_SERVER_URL;
const originalNextPublicLabServerApiKey = process.env.NEXT_PUBLIC_LAB_SERVER_API_KEY;
const originalNextPublicPfmAuthToken = process.env.NEXT_PUBLIC_PFM_AUTH_TOKEN;

describe('extractTrameSessionId', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.resetModules();
    setEnv('NEXT_PUBLIC_LAB_SERVER_URL', originalNextPublicLabServerUrl);
    setEnv('NEXT_PUBLIC_LAB_SERVER_API_KEY', originalNextPublicLabServerApiKey);
    setEnv('NEXT_PUBLIC_PFM_AUTH_TOKEN', originalNextPublicPfmAuthToken);
  });

  it('extracts session_id from a full Lab Server Gateway viewer URL', () => {
    expect(
      extractTrameSessionId('https://gateway.example.com/api/v1/trame/viewer/viz_a1b2c3d4'),
    ).toBe('viz_a1b2c3d4');
  });

  it('ignores the ?mode=trame query string', () => {
    expect(
      extractTrameSessionId('https://gateway.example.com/api/v1/trame/viewer/viz_a1b2c3d4?mode=trame'),
    ).toBe('viz_a1b2c3d4');
  });

  it('handles a relative orchestration viewer path', () => {
    expect(extractTrameSessionId('/trame/viewer/v001')).toBe('v001');
  });

  it('handles a relative gateway viewer path', () => {
    expect(extractTrameSessionId('/api/v1/trame/viewer/viz_a1b2c3d4')).toBe('viz_a1b2c3d4');
  });

  it('stops at the next path segment after the session_id', () => {
    expect(extractTrameSessionId('/api/v1/trame/viewer/viz_a1b2c3d4/extra')).toBe('viz_a1b2c3d4');
  });

  it('strips a hash fragment', () => {
    expect(extractTrameSessionId('/trame/viewer/viz_a1b2c3d4#section')).toBe('viz_a1b2c3d4');
  });

  it('decodes percent-encoded segments', () => {
    expect(extractTrameSessionId('/trame/viewer/viz%5Fa1b2')).toBe('viz_a1b2');
  });

  it('returns null for null / undefined / empty', () => {
    expect(extractTrameSessionId(null)).toBeNull();
    expect(extractTrameSessionId(undefined)).toBeNull();
    expect(extractTrameSessionId('')).toBeNull();
  });

  it('returns null when there is no /viewer/ segment', () => {
    expect(extractTrameSessionId('https://gateway.example.com/api/v1/sessions/viz_a1b2c3d4')).toBeNull();
  });

  it('returns null when the /viewer/ segment is empty', () => {
    expect(extractTrameSessionId('/api/v1/trame/viewer/')).toBeNull();
  });

  it('does not inject public Lab Server secrets into browser fetch headers', async () => {
    vi.resetModules();
    process.env.NEXT_PUBLIC_LAB_SERVER_URL = 'https://gateway.example.com';
    process.env.NEXT_PUBLIC_LAB_SERVER_API_KEY = 'public-api-key';
    process.env.NEXT_PUBLIC_PFM_AUTH_TOKEN = 'public-token';

    const fetchMock = vi.fn(async () => {
      return new Response(JSON.stringify({ field: 'TEMP' }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }) as unknown as typeof fetch;
    vi.stubGlobal('fetch', fetchMock);

    const { getLabserverClient } = await import('./labserver');
    await getLabserverClient().getViewState('viz_1');

    const [, init] = vi.mocked(fetchMock).mock.calls[0] as [string, RequestInit];
    const headers = new Headers(init.headers);

    expect(headers.has('X-API-Key')).toBe(false);
    expect(headers.has('Authorization')).toBe(false);
  });
});

function setEnv(name: string, value: string | undefined): void {
  if (value === undefined) {
    delete process.env[name];
    return;
  }

  process.env[name] = value;
}
