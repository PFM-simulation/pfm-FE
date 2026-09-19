import { ApiError, authFetch, createApiErrorFromResponse } from '../apiClient';
import { subscribeAuthSessionChanged } from '../authSessionEvents';

export const DOWNLOAD_MAX_BYTES = 256 * 1024 * 1024;

/** Keeps cancellation, session replacement and timeout active through body consumption. */
export async function withDownloadResponse<T>(
  path: string,
  signal: AbortSignal,
  consume: (response: Response, signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const controller = new AbortController();
  const abort = () => controller.abort(signal.reason);
  if (signal.aborted) abort();
  else signal.addEventListener('abort', abort, { once: true });
  const unsubscribe = subscribeAuthSessionChanged(() => controller.abort(new DOMException('Session changed', 'AbortError')));
  const timer = setTimeout(() => controller.abort(new DOMException('Download timed out', 'TimeoutError')), 1_800_000);
  const headerTimer = setTimeout(() => controller.abort(new DOMException('Response timed out', 'TimeoutError')), 60_000);
  let response: Response | undefined;
  try {
    controller.signal.throwIfAborted();
    response = await authFetch(path, { signal: controller.signal, cache: 'no-store' });
    clearTimeout(headerTimer);
    if (!response.ok) {
      const bytes = await readDownloadBytes(response, controller.signal, 16 * 1024);
      throw await createApiErrorFromResponse(new Response(bytes, { status: response.status, headers: response.headers }));
    }
    return await consume(response, controller.signal);
  } finally {
    controller.abort();
    if (response?.body && !response.body.locked) await response.body.cancel().catch(() => {});
    clearTimeout(timer);
    clearTimeout(headerTimer);
    unsubscribe();
    signal.removeEventListener('abort', abort);
  }
}

export function downloadContractError(): ApiError {
  return new ApiError(502, { error: { code: 'DOWNLOAD_CONTRACT_ERROR', message: '다운로드 응답을 확인할 수 없습니다. 다시 시도해 주세요.', details: { retryable: false } } });
}

/** Byte budgets and exact lengths are checked before any file is published to the browser. */
export async function readDownloadBytes(
  response: Response,
  signal: AbortSignal,
  maxBytes: number,
  expectedBytes?: number,
  onProgress?: (bytes: number) => void,
  createLimitError?: () => ApiError,
): Promise<Uint8Array<ArrayBuffer>> {
  if (!response.body) throw downloadContractError();
  if (expectedBytes !== undefined && expectedBytes > maxBytes) throw createLimitError?.() ?? downloadSizeError();
  const reader = response.body.getReader();
  const abort = () => { void reader.cancel(signal.reason).catch(() => {}); };
  signal.addEventListener('abort', abort, { once: true });
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      signal.throwIfAborted();
      let timer: ReturnType<typeof setTimeout> | undefined;
      const idle = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          void reader.cancel().catch(() => {});
          reject(new DOMException('Download stalled', 'TimeoutError'));
        }, 60_000);
      });
      const next = await Promise.race([reader.read(), idle]).finally(() => clearTimeout(timer));
      signal.throwIfAborted();
      if (next.done) break;
      size += next.value.byteLength;
      // CSV 소비자의 메모리 초과 오류와 작은 JSON 응답의 계약 오류를 구분한다.
      if (size > maxBytes) throw createLimitError?.() ?? (maxBytes < DOWNLOAD_MAX_BYTES ? downloadContractError() : downloadSizeError());
      if (expectedBytes !== undefined && size > expectedBytes) throw downloadContractError();
      chunks.push(next.value);
      onProgress?.(size);
    }
    if (expectedBytes !== undefined && size !== expectedBytes) throw downloadContractError();
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    return bytes;
  } finally {
    signal.removeEventListener('abort', abort);
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

export function downloadSizeError(maxBytes = DOWNLOAD_MAX_BYTES): ApiError {
  const message = maxBytes === DOWNLOAD_MAX_BYTES
    ? '브라우저 저장 한도를 초과했습니다. 더 작은 범위를 선택해 주세요.'
    : '데이터 크기 한도를 초과했습니다. 더 작은 timestep 범위를 선택해 주세요.';
  return new ApiError(413, { error: { code: 'DOWNLOAD_TOO_LARGE', message, details: { maxBytes, limitKind: 'browser' } } });
}
