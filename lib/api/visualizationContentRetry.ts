import { shouldRetryApiRequest } from '../apiClient';

export const VISUALIZATION_CONTENT_RETRY_LIMIT = 3;

const VISUALIZATION_CONTENT_RETRY_DELAYS_MS = [250, 500, 1_000] as const;

function abortReason(signal: AbortSignal): unknown {
  return signal.reason ?? new DOMException('The operation was aborted.', 'AbortError');
}

function waitForRetry(delayMs: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    return Promise.reject(abortReason(signal));
  }

  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      reject(signal ? abortReason(signal) : new DOMException('The operation was aborted.', 'AbortError'));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, delayMs);

    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export async function withVisualizationContentRetry<T>(
  request: () => Promise<T>,
  signal?: AbortSignal,
): Promise<T> {
  let failureCount = 0;

  while (true) {
    try {
      return await request();
    } catch (error) {
      if (!shouldRetryApiRequest(
        failureCount,
        error,
        VISUALIZATION_CONTENT_RETRY_LIMIT,
      )) {
        throw error;
      }

      const delayMs = VISUALIZATION_CONTENT_RETRY_DELAYS_MS[failureCount];
      failureCount += 1;
      await waitForRetry(delayMs, signal);
    }
  }
}
