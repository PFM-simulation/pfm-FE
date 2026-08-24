import { ApiError, authFetch, getRequiredPfmApiBaseUrl } from '../apiClient';

export type QueryParamValue = string | number | boolean | null | undefined;
export type QueryParams<TParams extends object = Record<string, QueryParamValue>> = {
  [Key in keyof TParams]: QueryParamValue;
};

export interface BinaryDownload {
  blob: Blob;
  filename: string;
  contentType: string;
}

export function withQuery<TParams extends object>(
  path: string,
  params: QueryParams<TParams> = {} as QueryParams<TParams>,
) {
  const qs = new URLSearchParams();

  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      qs.set(key, String(value));
    }
  });

  const suffix = qs.toString();
  return suffix ? `${path}?${suffix}` : path;
}

export function encodePathSegment(value: string) {
  return encodeURIComponent(value);
}

function apiErrorFromUnknownBody(status: number, fallbackMessage: string, parsed: unknown) {
  if (parsed && typeof parsed === 'object' && 'error' in parsed) {
    return new ApiError(status, parsed as { error: { code: string; message: string; details?: Record<string, unknown> } });
  }

  return new ApiError(status, {
    error: {
      code: 'UNKNOWN_ERROR',
      message: fallbackMessage,
      details: parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : undefined,
    },
  });
}

async function throwDownloadError(res: Response): Promise<never> {
  let parsed: unknown = null;

  try {
    const text = await res.text();
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }

  throw apiErrorFromUnknownBody(res.status, `Download failed (HTTP ${res.status})`, parsed);
}

/**
 * 인증된 바이너리 다운로드. `init` 을 주면 POST body 로 요청하는 endpoint(예: composite PNG)도
 * 같은 Content-Disposition 파일명 처리 경로를 재사용할 수 있다.
 */
export async function downloadBinary(
  path: string,
  fallbackFilename: string,
  init?: { method?: string; body?: string },
): Promise<BinaryDownload> {
  const res = await authFetch(path, init?.method
    ? {
      method: init.method,
      ...(init.body !== undefined ? { body: init.body } : {}),
    }
    : undefined);

  if (!res.ok) {
    await throwDownloadError(res);
  }

  const rawBlob = await res.blob();
  const contentType = res.headers.get('Content-Type') || rawBlob.type || 'application/octet-stream';
  const isCurrentRealmBlob: boolean = rawBlob instanceof Blob;
  const blob = isCurrentRealmBlob
    ? rawBlob
    : new Blob([await rawBlob.arrayBuffer()], { type: rawBlob.type || contentType });
  const filename =
    getFilenameFromContentDisposition(res.headers.get('Content-Disposition')) || fallbackFilename;

  return { blob, filename, contentType };
}

export function getFilenameFromContentDisposition(contentDisposition: string | null): string | null {
  if (!contentDisposition) return null;

  const encodedMatch = contentDisposition.match(/filename\*=UTF-8''([^;]+)/i);
  if (encodedMatch?.[1]) {
    try {
      return decodeURIComponent(encodedMatch[1].trim());
    } catch {
      return encodedMatch[1].trim();
    }
  }

  const quotedMatch = contentDisposition.match(/filename="([^"]+)"/i);
  if (quotedMatch?.[1]) return quotedMatch[1].trim();

  const plainMatch = contentDisposition.match(/filename=([^;]+)/i);
  return plainMatch?.[1]?.trim() || null;
}

export function createBackendWebSocketUrl<TParams extends object>(
  path: string,
  params: QueryParams<TParams> = {} as QueryParams<TParams>,
) {
  const url = new URL(path, getRequiredPfmApiBaseUrl());
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';

  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      url.searchParams.set(key, String(value));
    }
  });

  return url.toString();
}

/**
 * Sends an authenticated, best-effort request that may outlive the current page.
 *
 * Cleanup callers cannot await navigation/unmount work, so failures are intentionally
 * ignored. Token refresh is disabled because a second request is not reliable once the
 * document is being discarded.
 */
export function sendKeepaliveRequest(path: string, init: RequestInit = {}): void {
  try {
    void authFetch(
      path,
      {
        ...init,
        keepalive: true,
      },
      { refreshOnUnauthorized: false },
    ).catch(() => {});
  } catch {
    // Best-effort cleanup path.
  }
}
