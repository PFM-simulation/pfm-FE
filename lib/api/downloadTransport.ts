import { writeDownloadChunk, type DownloadChunkWriter } from '../downloads/chunks';
import { ApiError, authFetch, createApiErrorFromResponse } from '../apiClient';
import { subscribeAuthSessionChanged } from '../authSessionEvents';
import { DOWNLOAD_MAX_BYTES, downloadSizeMessage } from '../downloadLimits';

export { DOWNLOAD_MAX_BYTES } from '../downloadLimits';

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
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  const size = await copyDownloadBytes(response, signal, maxBytes, async chunk => { chunks.push(chunk); }, expectedBytes, onProgress, createLimitError);
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return bytes;
}

/** Stream the same validated response with bounded writes and downstream backpressure. */
export async function copyDownloadBytes(
  response: Response, signal: AbortSignal, maxBytes: number, write: DownloadChunkWriter,
  expectedBytes?: number, onProgress?: (bytes: number) => void, createLimitError?: () => ApiError,
): Promise<number> {
  if (!response.body) throw downloadContractError();
  if (expectedBytes !== undefined && expectedBytes > maxBytes) throw createLimitError?.() ?? downloadSizeError();
  const reader = response.body.getReader();
  const abort = () => { void reader.cancel(signal.reason).catch(() => {}); };
  signal.addEventListener('abort', abort, { once: true });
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
      await writeDownloadChunk(write, next.value, signal);
      onProgress?.(size);
    }
    if (expectedBytes !== undefined && size !== expectedBytes) throw downloadContractError();
    return size;
  } finally {
    signal.removeEventListener('abort', abort);
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

export function downloadSizeError(maxBytes = DOWNLOAD_MAX_BYTES): ApiError {
  const message = downloadSizeMessage(maxBytes);
  return new ApiError(413, { error: { code: 'DOWNLOAD_TOO_LARGE', message, details: { maxBytes, limitKind: 'browser' } } });
}
