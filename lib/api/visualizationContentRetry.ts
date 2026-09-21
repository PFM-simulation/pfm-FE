import { ApiError, shouldRetryApiRequest } from '../apiClient';
import { getAuthSessionEpoch, subscribeAuthSessionChanged } from '../authSessionEvents';

export const VISUALIZATION_CONTENT_RETRY_LIMIT = 2;
/** Whole-load UX limit, including queue, response bodies and backoff; not an upstream timeout. */
export const VISUALIZATION_LOAD_DEADLINE_MS = 180_000;
const RETRY_DELAYS_MS = [2_000, 4_000] as const;

export interface VisualizationRetryBudget { used: number; deadlineAt?: number; resourceKey?: string; authEpoch?: number }
const resumeAt = new Map<string, number>();
subscribeAuthSessionChanged(() => resumeAt.clear());

function deadlineError(): DOMException {
  return new DOMException('시각화 조회 제한 시간이 지났습니다. 다시 시도해 주세요.', 'TimeoutError');
}

/** Consumer-scoped cancellation preserves other consumers of shared transport. */
export async function withVisualizationLoadDeadline<T>(
  request: (signal: AbortSignal) => Promise<T>, signal: AbortSignal | undefined, budget: VisualizationRetryBudget,
): Promise<T> {
  budget.deadlineAt ??= Date.now() + VISUALIZATION_LOAD_DEADLINE_MS;
  budget.authEpoch ??= getAuthSessionEpoch();
  signal?.throwIfAborted();
  const remaining = budget.deadlineAt - Date.now();
  if (remaining <= 0) throw deadlineError();
  const controller = new AbortController();
  const unsubscribe = subscribeAuthSessionChanged(() => controller.abort(new DOMException('Session changed', 'AbortError')));
  const cancel = () => controller.abort(signal?.reason);
  signal?.addEventListener('abort', cancel, { once: true });
  const timer = setTimeout(() => controller.abort(deadlineError()), remaining);
  try {
    const result = await request(controller.signal);
    controller.signal.throwIfAborted();
    return result;
  } catch (error) {
    if (controller.signal.aborted) throw controller.signal.reason;
    throw error;
  } finally {
    unsubscribe();
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
  }
}

function waitForRetry(delayMs: number, signal: AbortSignal): Promise<void> {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', onAbort);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, delayMs);
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

/** One retry owner for manifest/chunks; manual loads also respect server cooldown. */
export async function withVisualizationContentRetry<T>(
  request: (signal: AbortSignal) => Promise<T>,
  signal?: AbortSignal,
  budget: VisualizationRetryBudget = { used: 0 },
): Promise<T> {
  return withVisualizationLoadDeadline(async loadSignal => {
    while (true) {
      loadSignal.throwIfAborted();
      if (budget.authEpoch !== getAuthSessionEpoch()) throw new DOMException('Session changed', 'AbortError');
      const serverWait = budget.resourceKey ? Math.max(0, (resumeAt.get(budget.resourceKey) ?? 0) - Date.now()) : 0;
      if (serverWait > 0) {
        const delay = serverWait + Math.random() * 500;
        if (Date.now() + delay >= budget.deadlineAt!) throw deadlineError();
        await waitForRetry(delay, loadSignal);
        continue;
      }
      try {
        return await request(loadSignal);
      } catch (error) {
        loadSignal.throwIfAborted();
        const retryAt = error instanceof ApiError
          ? error.retryAfterAt ?? (error.retryAfterMs !== undefined ? Date.now() + error.retryAfterMs : 0) : 0;
        if (retryAt > Date.now() && budget.resourceKey && budget.authEpoch === getAuthSessionEpoch()) {
          resumeAt.set(budget.resourceKey, Math.max(resumeAt.get(budget.resourceKey) ?? 0, retryAt));
          for (const [key, until] of resumeAt) if (until <= Date.now()) resumeAt.delete(key);
        }
        if ((error instanceof ApiError && [401, 403, 404, 409, 416, 422].includes(error.status))
          || !shouldRetryApiRequest(budget.used, error, VISUALIZATION_CONTENT_RETRY_LIMIT)) throw error;
        const delay = Math.max(RETRY_DELAYS_MS[budget.used], retryAt - Date.now()) + Math.random() * 500;
        if (Date.now() + delay >= budget.deadlineAt!) throw deadlineError();
        budget.used += 1;
        await waitForRetry(delay, loadSignal);
      }
    }
  }, signal, budget);
}
