import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  createBackendWebSocketUrl,
  downloadBinary,
  encodePathSegment,
  getFilenameFromContentDisposition,
  withQuery,
} from './http';
import { authFetch } from '../apiClient';

vi.mock('../apiClient', () => ({
  ApiError: class ApiError extends Error {
    status: number;
    code: string;
    details?: Record<string, unknown>;

    constructor(status: number, body: { error: { code: string; message: string; details?: Record<string, unknown> } }) {
      super(body.error.message);
      this.status = status;
      this.code = body.error.code;
      this.details = body.error.details;
    }
  },
  authFetch: vi.fn(),
  getRequiredPfmApiBaseUrl: vi.fn(() => 'https://pfm.test'),
}));

describe('api http helpers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('builds query strings without empty values', () => {
    expect(withQuery('/api/v1/items', {
      page: 1,
      size: 20,
      empty: '',
      missing: undefined,
      refresh: false,
    })).toBe('/api/v1/items?page=1&size=20&refresh=false');
  });

  it('encodes path segments', () => {
    expect(encodePathSegment('result/phase 1')).toBe('result%2Fphase%201');
  });

  it('extracts encoded and quoted filenames', () => {
    expect(getFilenameFromContentDisposition("attachment; filename*=UTF-8''phase%201.png"))
      .toBe('phase 1.png');
    expect(getFilenameFromContentDisposition('attachment; filename="phase.png"'))
      .toBe('phase.png');
  });

  it('builds websocket urls from backend base url', () => {
    expect(createBackendWebSocketUrl('/api/v1/visualizations/viz%201/ws', {
      accessToken: 'unit-test-access-token-not-a-credential',
    })).toBe('wss://pfm.test/api/v1/visualizations/viz%201/ws?accessToken=unit-test-access-token-not-a-credential');
  });

  it('downloads binary payloads with filename and content type metadata', async () => {
    vi.mocked(authFetch).mockResolvedValue(new Response(new Blob(['png'], { type: 'image/png' }), {
      status: 200,
      headers: {
        'Content-Disposition': 'attachment; filename="phase.png"',
        'Content-Type': 'image/png',
      },
    }));

    await expect(downloadBinary('/api/v1/results/result-1/files/file-1/download', 'fallback.bin'))
      .resolves.toMatchObject({
        filename: 'phase.png',
        contentType: 'image/png',
      });
  });

  it('preserves download error envelopes as ApiError instances', async () => {
    vi.mocked(authFetch).mockResolvedValue(new Response(JSON.stringify({
      error: {
        code: 'UPSTREAM_REQUEST_ERROR',
        message: 'download failed',
        details: { operation: 'downloadResultFile' },
      },
    }), {
      status: 502,
      headers: { 'Content-Type': 'application/json' },
    }));

    await expect(downloadBinary('/api/v1/results/result-1/files/file-1/download', 'fallback.bin'))
      .rejects.toMatchObject({
        status: 502,
        code: 'UPSTREAM_REQUEST_ERROR',
        details: { operation: 'downloadResultFile' },
      });
  });
});
