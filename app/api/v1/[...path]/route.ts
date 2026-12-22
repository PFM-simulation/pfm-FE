import { NextRequest, NextResponse } from 'next/server';
import { proxyResponseStream } from '@/lib/server/proxyResponseStream';
import { isVisualizationChunkPath, requestVisualizationChunk } from '@/lib/server/visualizationChunkTransport';

export const dynamic = 'force-dynamic';

const HOP_BY_HOP_HEADERS = new Set([
  'connection',
  'content-length',
  'host',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
]);

const RESPONSE_HEADERS_TO_DROP = new Set([
  'content-encoding',
  'content-length',
  'transfer-encoding',
]);

function normalizeApiBaseUrl(value: string): string {
  return value
    .replace(/\/+$/, '')
    .replace(/\/api\/v1$/i, '');
}

function getBackendBaseUrl(): string {
  return normalizeApiBaseUrl(
    process.env.NEXT_PUBLIC_PFM_API_URL ||
      process.env.NEXT_PUBLIC_PFM_API_BASE_URL ||
      '',
  );
}

function createProxyRequestHeaders(request: NextRequest): Headers {
  const headers = new Headers(request.headers);

  HOP_BY_HOP_HEADERS.forEach((headerName) => headers.delete(headerName));
  return headers;
}

function createProxyResponseHeaders(response: Response, preserveLength: boolean, preserveEncoding: boolean): Headers {
  const headers = new Headers(response.headers);

  RESPONSE_HEADERS_TO_DROP.forEach((headerName) => headers.delete(headerName));
  HOP_BY_HOP_HEADERS.forEach((headerName) => headers.delete(headerName));
  if (preserveEncoding && response.headers.has('content-encoding')) {
    headers.set('content-encoding', response.headers.get('content-encoding')!);
  }
  if (preserveLength && response.headers.has('content-length')) {
    headers.set('content-length', response.headers.get('content-length')!);
  }
  if (preserveLength) {
    // Preserve CSV bytes and the API server's visualization transfer representation.
    headers.set('cache-control', 'private, no-store, no-transform');
  }
  return headers;
}

function recaptchaError(status: number, code: string): NextResponse {
  return NextResponse.json(
    { error: { code, message: 'reCAPTCHA verification failed.' } },
    { status },
  );
}

async function verifyLoginRecaptcha(
  request: NextRequest,
  body: ArrayBuffer,
): Promise<{ body: string } | { error: NextResponse }> {
  const secret = process.env.RECAPTCHA_SECRET_KEY?.trim();
  if (!secret) return { error: recaptchaError(503, 'RECAPTCHA_CONFIGURATION_ERROR') };

  let login: Record<string, unknown>;
  try {
    login = JSON.parse(new TextDecoder().decode(body));
    if (!login || typeof login !== 'object' || Array.isArray(login)) throw new Error('Invalid login payload');
  } catch {
    return { error: recaptchaError(400, 'RECAPTCHA_REQUIRED') };
  }

  const token = login.recaptchaToken;
  if (typeof token !== 'string' || !token || token.length > 4096) {
    return { error: recaptchaError(400, 'RECAPTCHA_REQUIRED') };
  }

  let verification: { success?: boolean; hostname?: string };
  try {
    const response = await fetch('https://www.google.com/recaptcha/api/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret, response: token }),
      signal: AbortSignal.timeout(5000),
      cache: 'no-store',
    });
    if (!response.ok) return { error: recaptchaError(502, 'RECAPTCHA_UNAVAILABLE') };
    verification = await response.json();
  } catch {
    return { error: recaptchaError(502, 'RECAPTCHA_UNAVAILABLE') };
  }

  if (verification.success !== true || verification.hostname?.toLowerCase() !== request.nextUrl.hostname.toLowerCase()) {
    return { error: recaptchaError(403, 'RECAPTCHA_FAILED') };
  }

  delete login.recaptchaToken;
  return { body: JSON.stringify(login) };
}

async function proxy(request: NextRequest): Promise<NextResponse> {
  const backendBaseUrl = getBackendBaseUrl();
  if (!backendBaseUrl) {
    return NextResponse.json(
      {
        error: {
          code: 'CONFIGURATION_ERROR',
          message:
            'PFM API base URL is not configured. Set NEXT_PUBLIC_PFM_API_URL or NEXT_PUBLIC_PFM_API_BASE_URL.',
        },
      },
      { status: 500 },
    );
  }

  const targetUrl = `${backendBaseUrl}${request.nextUrl.pathname}${request.nextUrl.search}`;
  let body: ArrayBuffer | string | undefined = request.method === 'GET' || request.method === 'HEAD'
    ? undefined
    : await request.arrayBuffer();
  if (request.method === 'POST' && request.nextUrl.pathname === '/api/v1/auth/login') {
    const verified = await verifyLoginRecaptcha(request, body as ArrayBuffer);
    if ('error' in verified) return verified.error;
    body = verified.body;
  }
  const upstreamController = new AbortController();
  const abortFromClient = () => upstreamController.abort(request.signal.reason);
  const isIntegratedDownload = /^\/api\/v1\/jobs\/[^/]+\/integrated-data\/download$/.test(request.nextUrl.pathname);
  const isRawVisualizationChunk = (request.method === 'GET' || request.method === 'HEAD')
    && isVisualizationChunkPath(request.nextUrl.pathname);
  const headers = createProxyRequestHeaders(request);
  if (isIntegratedDownload) headers.set('accept-encoding', 'identity');
  let ownsBody = false;
  const cleanup = () => {
    request.signal.removeEventListener('abort', abortFromClient);
    upstreamController.abort();
  };

  if (request.signal.aborted) {
    abortFromClient();
  } else {
    request.signal.addEventListener('abort', abortFromClient, { once: true });
  }

  try {
    const response = isRawVisualizationChunk ? await requestVisualizationChunk(targetUrl, {
      method: request.method as 'GET' | 'HEAD',
      headers,
      signal: upstreamController.signal,
    }) : await fetch(targetUrl, {
      method: request.method,
      headers,
      body,
      redirect: 'manual',
      signal: upstreamController.signal,
    });

    const encoding = response.headers.get('content-encoding');
    if (isIntegratedDownload && response.ok && encoding && encoding !== 'identity') {
      await response.body?.cancel();
      throw new Error('Expected an uncompressed CSV stream');
    }
    const responseBody = response.body ? proxyResponseStream(response.body, upstreamController.signal, cleanup) : null;
    const result = new NextResponse(responseBody, {
      status: response.status,
      statusText: response.statusText,
      headers: createProxyResponseHeaders(
        response,
        isRawVisualizationChunk || (isIntegratedDownload && response.ok),
        isRawVisualizationChunk,
      ),
    });
    ownsBody = responseBody !== null;
    return result;
  } catch {
    return NextResponse.json(
      {
        error: {
          code: 'UPSTREAM_REQUEST_ERROR',
          message: 'PFM API request failed.',
          details: { retryable: true },
        },
      },
      { status: 502 },
    );
  } finally {
    if (!ownsBody) cleanup();
  }
}

export function GET(request: NextRequest) {
  return proxy(request);
}

export function HEAD(request: NextRequest) {
  return proxy(request);
}

export function POST(request: NextRequest) {
  return proxy(request);
}

export function PATCH(request: NextRequest) {
  return proxy(request);
}

export function PUT(request: NextRequest) {
  return proxy(request);
}

export function DELETE(request: NextRequest) {
  return proxy(request);
}
