'use client';

import { useCallback, useEffect, useRef } from 'react';

import { isAmbiguousCreateError, normalizeApiError } from '@/lib/api/errors';
import {
  createVisualization,
  deleteVisualization,
  deleteVisualizationKeepalive,
  isVisualizationControllable,
  refreshVisualization,
  type CreateVisualizationBody,
  type CreateVisualizationResponse,
  type RefreshVisualizationResponse,
  type VisualizationStatus,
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

interface ActiveVisualizationSessionIdentity {
  resultId: string;
  visualizationId: string;
}

interface PrepareVisualizationSessionOptions {
  onCreateAmbiguous?: () => void;
  onCreated?: () => void;
  onRefresh?: (response: RefreshVisualizationResponse) => void;
}

export type VisualizationPreparationResult =
  | {
      outcome: 'not-controllable';
      visualizationStatus: VisualizationStatus;
    }
  | {
      outcome: 'ready' | 'error';
      readiness: RefreshVisualizationResponse;
    };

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

/**
 * Backend visualization session의 identity, create/readiness polling, cleanup을 단일 소유한다.
 * public visualization ID는 렌더링 state나 persisted store에 복제하지 않는다.
 */
export function useVisualizationSession() {
  const activeSessionIdentityRef = useRef<ActiveVisualizationSessionIdentity | null>(null);
  const operationGenerationRef = useRef(0);
  const pollingControllerRef = useRef<AbortController | null>(null);

  const stopVisualizationReadinessPolling = useCallback(() => {
    pollingControllerRef.current?.abort();
    pollingControllerRef.current = null;
  }, []);

  const releaseSessionKeepalive = useCallback((identity: ActiveVisualizationSessionIdentity) => {
    if (activeSessionIdentityRef.current !== identity) return;

    activeSessionIdentityRef.current = null;
    deleteVisualizationKeepalive(identity.visualizationId);
  }, []);

  /** 사용자가 명시적으로 닫을 때는 DELETE 완료 뒤에만 current handle을 비운다. */
  const closeActiveVisualizationSession = useCallback(async () => {
    operationGenerationRef.current += 1;
    stopVisualizationReadinessPolling();

    const identity = activeSessionIdentityRef.current;
    if (!identity) return;

    await deleteVisualization(identity.visualizationId);
    if (activeSessionIdentityRef.current === identity) {
      activeSessionIdentityRef.current = null;
    }
  }, [stopVisualizationReadinessPolling]);

  /** 화면/session 전환과 unmount에서는 현재 handle을 먼저 비우고 best-effort로 정리한다. */
  const cleanupVisualizationSession = useCallback(() => {
    operationGenerationRef.current += 1;
    stopVisualizationReadinessPolling();

    const identity = activeSessionIdentityRef.current;
    activeSessionIdentityRef.current = null;
    if (identity) {
      deleteVisualizationKeepalive(identity.visualizationId);
    }
  }, [stopVisualizationReadinessPolling]);

  const prepareVisualizationSession = useCallback(async (
    resultId: string,
    body: CreateVisualizationBody,
    options: PrepareVisualizationSessionOptions = {},
  ): Promise<VisualizationPreparationResult | null> => {
    const operationGeneration = operationGenerationRef.current + 1;
    operationGenerationRef.current = operationGeneration;
    stopVisualizationReadinessPolling();

    const isCurrentOperation = () => (
      operationGenerationRef.current === operationGeneration
    );

    const previousIdentity = activeSessionIdentityRef.current;
    if (previousIdentity) {
      try {
        await deleteVisualization(previousIdentity.visualizationId);
      } catch (error) {
        if (!isCurrentOperation()) return null;
        throw error;
      }

      if (!isCurrentOperation()) return null;
      if (activeSessionIdentityRef.current === previousIdentity) {
        activeSessionIdentityRef.current = null;
      }
    }

    let visualization: CreateVisualizationResponse;
    try {
      visualization = await createVisualization(resultId, body);
    } catch (error) {
      if (isCurrentOperation() && isAmbiguousCreateError(error)) {
        options.onCreateAmbiguous?.();
      }
      throw error;
    }

    const identity: ActiveVisualizationSessionIdentity = {
      resultId,
      visualizationId: visualization.visualizationId,
    };
    if (!isCurrentOperation()) {
      deleteVisualizationKeepalive(identity.visualizationId);
      return null;
    }

    activeSessionIdentityRef.current = identity;
    options.onCreated?.();

    if (!isVisualizationControllable(visualization.status)) {
      releaseSessionKeepalive(identity);
      return {
        outcome: 'not-controllable',
        visualizationStatus: visualization.status,
      };
    }

    const controller = new AbortController();
    pollingControllerRef.current = controller;

    try {
      while (!controller.signal.aborted && isCurrentOperation()) {
        try {
          const response = await refreshVisualization(identity.visualizationId);
          if (
            controller.signal.aborted
            || !isCurrentOperation()
            || activeSessionIdentityRef.current !== identity
          ) return null;

          options.onRefresh?.(response);
          if (response.status === 'ready') {
            return { outcome: 'ready', readiness: response };
          }
          if (response.status === 'error') {
            releaseSessionKeepalive(identity);
            return { outcome: 'error', readiness: response };
          }
        } catch (error) {
          if (controller.signal.aborted || !isCurrentOperation()) return null;

          const status = normalizeApiError(error).status;
          if (status && TERMINAL_VISUALIZATION_READINESS_HTTP_STATUSES.has(status)) {
            releaseSessionKeepalive(identity);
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
  }, [releaseSessionKeepalive, stopVisualizationReadinessPolling]);

  useEffect(() => cleanupVisualizationSession, [cleanupVisualizationSession]);

  return {
    cleanupVisualizationSession,
    closeActiveVisualizationSession,
    prepareVisualizationSession,
  };
}
