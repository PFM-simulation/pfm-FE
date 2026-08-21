import { useCallback, useEffect, useRef } from 'react';

import { normalizeApiError } from '@/lib/api/errors';
import {
  refreshVisualization,
  type RefreshVisualizationResponse,
} from '@/lib/api/visualizations';

export const VISUALIZATION_READINESS_POLL_INTERVAL_MS = 3_000;

const TERMINAL_VISUALIZATION_READINESS_HTTP_STATUSES = new Set([
  400,
  401,
  403,
  404,
  409,
  422,
]);

function waitForNextVisualizationReadinessPoll(signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.resolve();

  return new Promise((resolve) => {
    let timeoutId: ReturnType<typeof setTimeout>;
    const finishWaiting = () => {
      clearTimeout(timeoutId);
      signal.removeEventListener('abort', finishWaiting);
      resolve();
    };

    timeoutId = setTimeout(finishWaiting, VISUALIZATION_READINESS_POLL_INTERVAL_MS);
    signal.addEventListener('abort', finishWaiting, { once: true });
    if (signal.aborted) finishWaiting();
  });
}

interface WaitForVisualizationReadinessOptions {
  onRefresh?: (response: RefreshVisualizationResponse) => void;
}

/**
 * Trame refresh가 ready 또는 error를 반환할 때까지 순차 polling한다.
 * 새 polling을 시작하거나 화면을 떠나면 이전 generation의 응답은 폐기한다.
 */
export function useVisualizationReadinessPolling() {
  const pollingControllerRef = useRef<AbortController | null>(null);

  const stopVisualizationReadinessPolling = useCallback(() => {
    pollingControllerRef.current?.abort();
    pollingControllerRef.current = null;
  }, []);

  const waitForVisualizationReadiness = useCallback(async (
    visualizationId: string,
    options: WaitForVisualizationReadinessOptions = {},
  ): Promise<RefreshVisualizationResponse | null> => {
    stopVisualizationReadinessPolling();

    const controller = new AbortController();
    pollingControllerRef.current = controller;

    try {
      while (!controller.signal.aborted) {
        try {
          const response = await refreshVisualization(visualizationId);
          if (controller.signal.aborted) return null;

          options.onRefresh?.(response);
          if (response.status === 'ready' || response.status === 'error') {
            return response;
          }
        } catch (error) {
          if (controller.signal.aborted) return null;

          const status = normalizeApiError(error).status;
          if (status && TERMINAL_VISUALIZATION_READINESS_HTTP_STATUSES.has(status)) {
            throw error;
          }
        }

        await waitForNextVisualizationReadinessPoll(controller.signal);
      }

      return null;
    } finally {
      if (pollingControllerRef.current === controller) {
        pollingControllerRef.current = null;
      }
    }
  }, [stopVisualizationReadinessPolling]);

  useEffect(() => stopVisualizationReadinessPolling, [stopVisualizationReadinessPolling]);

  return {
    stopVisualizationReadinessPolling,
    waitForVisualizationReadiness,
  };
}
