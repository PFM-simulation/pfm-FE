'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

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
import type { VisualizationPreparationState } from './workflowTypes';

export const VISUALIZATION_READINESS_POLL_INTERVAL_MS = 3_000;

const INITIAL_VISUALIZATION_PREPARATION_STATE: VisualizationPreparationState = {
  phase: 'idle',
  resultId: null,
  attempt: 0,
  startedAt: null,
  lastCheckedAt: null,
  lastError: null,
};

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
    const finishWaiting = () => {
      clearTimeout(timeoutId);
      signal.removeEventListener('abort', finishWaiting);
      resolve();
    };

    const timeoutId = setTimeout(finishWaiting, VISUALIZATION_READINESS_POLL_INTERVAL_MS);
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
  const [preparationState, setPreparationState] = useState<VisualizationPreparationState>(
    INITIAL_VISUALIZATION_PREPARATION_STATE,
  );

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
    if (!identity) {
      setPreparationState(INITIAL_VISUALIZATION_PREPARATION_STATE);
      return;
    }

    await deleteVisualization(identity.visualizationId);
    if (activeSessionIdentityRef.current === identity) {
      activeSessionIdentityRef.current = null;
    }
    setPreparationState(INITIAL_VISUALIZATION_PREPARATION_STATE);
  }, [stopVisualizationReadinessPolling]);

  /** 화면/session 전환과 unmount에서는 현재 handle을 먼저 비우고 best-effort로 정리한다. */
  const cleanupVisualizationSession = useCallback((shouldResetState = true) => {
    operationGenerationRef.current += 1;
    stopVisualizationReadinessPolling();

    const identity = activeSessionIdentityRef.current;
    activeSessionIdentityRef.current = null;
    if (identity) {
      deleteVisualizationKeepalive(identity.visualizationId);
    }
    if (shouldResetState) {
      setPreparationState(INITIAL_VISUALIZATION_PREPARATION_STATE);
    }
  }, [stopVisualizationReadinessPolling]);

  /** 준비 중 사용자가 취소하면 현재 요청을 중단하고 생성된 session이 있으면 종료한다. */
  const cancelVisualizationPreparation = useCallback(async () => {
    operationGenerationRef.current += 1;
    stopVisualizationReadinessPolling();

    const identity = activeSessionIdentityRef.current;
    setPreparationState((current) => ({
      ...current,
      phase: 'cancelled',
      lastCheckedAt: Date.now(),
      lastError: null,
    }));

    if (!identity) return;

    try {
      await deleteVisualization(identity.visualizationId);
      if (activeSessionIdentityRef.current === identity) {
        activeSessionIdentityRef.current = null;
      }
    } catch (error) {
      const normalized = normalizeApiError(error);
      setPreparationState((current) => ({
        ...current,
        phase: 'failed',
        lastCheckedAt: Date.now(),
        lastError: normalized.userMessage,
      }));
      throw error;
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

    const controller = new AbortController();
    pollingControllerRef.current = controller;
    setPreparationState({
      phase: 'creating',
      resultId,
      attempt: 0,
      startedAt: Date.now(),
      lastCheckedAt: null,
      lastError: null,
    });

    const isCurrentOperation = () => (
      operationGenerationRef.current === operationGeneration
    );
    const clearCurrentController = () => {
      if (pollingControllerRef.current === controller) {
        pollingControllerRef.current = null;
      }
    };

    const previousIdentity = activeSessionIdentityRef.current;
    if (previousIdentity) {
      try {
        await deleteVisualization(previousIdentity.visualizationId, { signal: controller.signal });
      } catch (error) {
        clearCurrentController();
        if (controller.signal.aborted || !isCurrentOperation()) return null;
        const normalized = normalizeApiError(error);
        setPreparationState((current) => ({
          ...current,
          phase: 'failed',
          lastCheckedAt: Date.now(),
          lastError: normalized.userMessage,
        }));
        throw error;
      }

      if (!isCurrentOperation()) {
        clearCurrentController();
        return null;
      }
      if (activeSessionIdentityRef.current === previousIdentity) {
        activeSessionIdentityRef.current = null;
      }
    }

    let visualization: CreateVisualizationResponse;
    try {
      visualization = await createVisualization(resultId, body, { signal: controller.signal });
    } catch (error) {
      clearCurrentController();
      if (controller.signal.aborted || !isCurrentOperation()) {
        // 요청이 client에서 중단돼도 server가 이미 resource를 만들었을 수 있다.
        options.onCreateAmbiguous?.();
        return null;
      }
      if (isCurrentOperation() && isAmbiguousCreateError(error)) {
        options.onCreateAmbiguous?.();
        const normalized = normalizeApiError(error);
        setPreparationState((current) => ({
          ...current,
          phase: 'uncertain',
          lastCheckedAt: Date.now(),
          lastError: normalized.userMessage,
        }));
      } else {
        const normalized = normalizeApiError(error);
        setPreparationState((current) => ({
          ...current,
          phase: 'failed',
          lastCheckedAt: Date.now(),
          lastError: normalized.userMessage,
        }));
      }
      throw error;
    }

    const identity: ActiveVisualizationSessionIdentity = {
      resultId,
      visualizationId: visualization.visualizationId,
    };
    if (!isCurrentOperation()) {
      clearCurrentController();
      deleteVisualizationKeepalive(identity.visualizationId);
      return null;
    }

    activeSessionIdentityRef.current = identity;
    options.onCreated?.();

    if (!isVisualizationControllable(visualization.status)) {
      clearCurrentController();
      releaseSessionKeepalive(identity);
      setPreparationState((current) => ({
        ...current,
        phase: 'failed',
        lastCheckedAt: Date.now(),
        lastError: 'Visualization session is not controllable.',
      }));
      return {
        outcome: 'not-controllable',
        visualizationStatus: visualization.status,
      };
    }

    try {
      while (!controller.signal.aborted && isCurrentOperation()) {
        setPreparationState((current) => ({
          ...current,
          phase: current.phase === 'retrying' ? 'retrying' : 'initializing',
          attempt: current.attempt + 1,
          lastError: current.phase === 'retrying' ? current.lastError : null,
        }));
        try {
          const response = await refreshVisualization(identity.visualizationId, {
            signal: controller.signal,
          });
          if (
            controller.signal.aborted
            || !isCurrentOperation()
            || activeSessionIdentityRef.current !== identity
          ) return null;

          options.onRefresh?.(response);
          const checkedAt = Date.now();
          if (response.status === 'ready') {
            setPreparationState((current) => ({
              ...current,
              phase: 'ready',
              lastCheckedAt: checkedAt,
              lastError: null,
            }));
            return { outcome: 'ready', readiness: response };
          }
          if (response.status === 'error') {
            releaseSessionKeepalive(identity);
            setPreparationState((current) => ({
              ...current,
              phase: 'failed',
              lastCheckedAt: checkedAt,
              lastError: 'Visualization server returned an error while preparing the session.',
            }));
            return { outcome: 'error', readiness: response };
          }
          setPreparationState((current) => ({
            ...current,
            phase: 'initializing',
            lastCheckedAt: checkedAt,
            lastError: null,
          }));
        } catch (error) {
          if (controller.signal.aborted || !isCurrentOperation()) return null;

          const normalized = normalizeApiError(error);
          const status = normalized.status;
          if (status && TERMINAL_VISUALIZATION_READINESS_HTTP_STATUSES.has(status)) {
            releaseSessionKeepalive(identity);
            setPreparationState((current) => ({
              ...current,
              phase: 'failed',
              lastCheckedAt: Date.now(),
              lastError: normalized.userMessage,
            }));
            throw error;
          }
          setPreparationState((current) => ({
            ...current,
            phase: 'retrying',
            lastCheckedAt: Date.now(),
            lastError: normalized.userMessage,
          }));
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

  useEffect(() => () => cleanupVisualizationSession(false), [cleanupVisualizationSession]);

  return {
    preparationState,
    cancelVisualizationPreparation,
    cleanupVisualizationSession,
    closeActiveVisualizationSession,
    prepareVisualizationSession,
  };
}
