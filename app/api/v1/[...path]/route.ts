import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const VISUALIZATION_REFRESH_PROXY_TIMEOUT_MS = 30_000;
const VISUALIZATION_REFRESH_PATH_PATTERN = /\/api\/v1\/visualizations\/[^/]+\/refresh$/;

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

function createProxyResponseHeaders(response: Response): Headers {
  const headers = new Headers(response.headers);

  RESPONSE_HEADERS_TO_DROP.forEach((headerName) => headers.delete(headerName));
  return headers;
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
  const body = request.method === 'GET' || request.method === 'HEAD'
    ? undefined
    : await request.arrayBuffer();
  const upstreamController = new AbortController();
  let didTimeout = false;
  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  const abortFromClient = () => upstreamController.abort(request.signal.reason);

  if (request.signal.aborted) {
    abortFromClient();
  } else {
    request.signal.addEventListener('abort', abortFromClient, { once: true });
  }

  if (VISUALIZATION_REFRESH_PATH_PATTERN.test(request.nextUrl.pathname)) {
    timeoutId = setTimeout(() => {
      didTimeout = true;
      upstreamController.abort(new DOMException('Visualization refresh proxy timed out', 'TimeoutError'));
    }, VISUALIZATION_REFRESH_PROXY_TIMEOUT_MS);
  }

  try {
    const response = await fetch(targetUrl, {
      method: request.method,
      headers: createProxyRequestHeaders(request),
      body,
      redirect: 'manual',
      signal: upstreamController.signal,
    });

    return new NextResponse(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: createProxyResponseHeaders(response),
    });
  } catch {
    return NextResponse.json(
      {
        error: {
          code: 'UPSTREAM_REQUEST_ERROR',
          message: didTimeout
            ? 'PFM visualization refresh timed out.'
            : 'PFM API request failed.',
          details: { retryable: true },
        },
      },
      { status: didTimeout ? 504 : 502 },
    );
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
    request.signal.removeEventListener('abort', abortFromClient);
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
