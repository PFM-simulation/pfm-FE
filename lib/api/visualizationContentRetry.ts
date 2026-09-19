import { ApiError, shouldRetryApiRequest } from '../apiClient';

export const VISUALIZATION_CONTENT_RETRY_LIMIT = 2;

const VISUALIZATION_CONTENT_RETRY_DELAYS_MS = [2_000, 4_000] as const;

export interface VisualizationRetryBudget { used: number }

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
  budget: VisualizationRetryBudget = { used: 0 },
): Promise<T> {

  while (true) {
    try {
      signal?.throwIfAborted();
      return await request();
    } catch (error) {
      if (signal?.aborted || (error instanceof ApiError && [401, 403, 404, 409, 416, 422].includes(error.status)) || !shouldRetryApiRequest(
        budget.used,
        error,
        VISUALIZATION_CONTENT_RETRY_LIMIT,
      )) {
        throw error;
      }

      const delayMs = Math.max(VISUALIZATION_CONTENT_RETRY_DELAYS_MS[budget.used] + Math.random() * 500,
        error instanceof ApiError ? error.retryAfterMs ?? 0 : 0);
      budget.used += 1;
      await waitForRetry(delayMs, signal);
    }
  }
}
