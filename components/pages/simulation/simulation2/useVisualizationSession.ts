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
import { registerVisualizationLogoutCleanup } from '@/lib/api/visualizationSessionRegistry';
import type { VisualizationPreparationState } from './workflowTypes';

export const VISUALIZATION_READINESS_POLL_INTERVAL_MS = 3_000;

type VisualizationSessionPreparationState = Omit<VisualizationPreparationState, 'phase'> & {
  phase:
    | 'idle'
    | 'creating'
    | 'initializing'
    | 'retrying'
    | 'ready'
    | 'uncertain'
    | 'failed'
    | 'cancelled';
  attempt: number;
};

const INITIAL_VISUALIZATION_PREPARATION_STATE: VisualizationSessionPreparationState = {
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
 * 여러 Backend visualization create/readiness lifecycle을 독립적으로 추적한다.
 * UI state는 마지막 요청만 반영하지만 이전 polling/session은 로그아웃·화면 cleanup 전까지 유지한다.
 */
export function useVisualizationSession() {
  const operationSequenceRef = useRef(0);
  const foregroundOperationIdRef = useRef<number | null>(null);
  const controllersByOperationRef = useRef(new Map<number, AbortController>());
  const identitiesByOperationRef = useRef(new Map<number, ActiveVisualizationSessionIdentity>());
  const [preparationState, setPreparationState] = useState<VisualizationSessionPreparationState>(
    INITIAL_VISUALIZATION_PREPARATION_STATE,
  );

  const updateForegroundPreparationState = useCallback((
    operationId: number,
    update: (
      current: VisualizationSessionPreparationState,
    ) => VisualizationSessionPreparationState,
  ) => {
    if (foregroundOperationIdRef.current !== operationId) return;
    setPreparationState(update);
  }, []);

  const releaseSessionKeepalive = useCallback((
    operationId: number,
    identity: ActiveVisualizationSessionIdentity,
  ) => {
    if (identitiesByOperationRef.current.get(operationId) !== identity) return;
    identitiesByOperationRef.current.delete(operationId);
    deleteVisualizationKeepalive(identity.visualizationId);
  }, []);

  /** 현재 화면이 가리키는 session만 닫고 다른 준비 작업은 유지한다. */
  const closeActiveVisualizationSession = useCallback(async () => {
    const operationId = foregroundOperationIdRef.current;
    if (operationId === null) {
      setPreparationState(INITIAL_VISUALIZATION_PREPARATION_STATE);
      return;
    }

    controllersByOperationRef.current.get(operationId)?.abort();
    controllersByOperationRef.current.delete(operationId);
    const identity = identitiesByOperationRef.current.get(operationId);
    if (identity) {
      await deleteVisualization(identity.visualizationId);
      if (identitiesByOperationRef.current.get(operationId) === identity) {
        identitiesByOperationRef.current.delete(operationId);
      }
    }
    if (foregroundOperationIdRef.current === operationId) {
      foregroundOperationIdRef.current = null;
      setPreparationState(INITIAL_VISUALIZATION_PREPARATION_STATE);
    }
  }, []);

  /** 화면/session 전환과 unmount에서는 추적 중인 모든 session을 best-effort로 정리한다. */
  const cleanupVisualizationSession = useCallback((shouldResetState = true) => {
    controllersByOperationRef.current.forEach(controller => controller.abort());
    controllersByOperationRef.current.clear();
    const identities = Array.from(identitiesByOperationRef.current.values());
    identitiesByOperationRef.current.clear();
    identities.forEach(identity => deleteVisualizationKeepalive(identity.visualizationId));
    foregroundOperationIdRef.current = null;
    if (shouldResetState) {
      setPreparationState(INITIAL_VISUALIZATION_PREPARATION_STATE);
    }
  }, []);

  /** 로그아웃은 Job을 건드리지 않고 모든 visualization 요청/session만 token 폐기 전에 정리한다. */
  const closeAllVisualizationSessionsForLogout = useCallback(async () => {
    controllersByOperationRef.current.forEach(controller => controller.abort());
    controllersByOperationRef.current.clear();
    const identities = Array.from(identitiesByOperationRef.current.values());
    identitiesByOperationRef.current.clear();
    foregroundOperationIdRef.current = null;
    setPreparationState(INITIAL_VISUALIZATION_PREPARATION_STATE);
    await Promise.allSettled(
      identities.map(identity => deleteVisualization(identity.visualizationId)),
    );
  }, []);

  /** 준비 취소는 현재 화면 target만 중단하고 다른 background 준비 작업은 유지한다. */
  const cancelVisualizationPreparation = useCallback(async () => {
    const operationId = foregroundOperationIdRef.current;
    if (operationId === null) return;

    controllersByOperationRef.current.get(operationId)?.abort();
    controllersByOperationRef.current.delete(operationId);
    updateForegroundPreparationState(operationId, current => ({
      ...current,
      phase: 'cancelled',
      lastCheckedAt: Date.now(),
      lastError: null,
    }));

    const identity = identitiesByOperationRef.current.get(operationId);
    if (!identity) return;

    try {
      await deleteVisualization(identity.visualizationId);
      if (identitiesByOperationRef.current.get(operationId) === identity) {
        identitiesByOperationRef.current.delete(operationId);
      }
    } catch (error) {
      const normalized = normalizeApiError(error);
      updateForegroundPreparationState(operationId, current => ({
        ...current,
        phase: 'failed',
        lastCheckedAt: Date.now(),
        lastError: normalized.userMessage,
      }));
      throw error;
    }
  }, [updateForegroundPreparationState]);

  const prepareVisualizationSession = useCallback(async (
    resultId: string,
    body: CreateVisualizationBody,
    options: PrepareVisualizationSessionOptions = {},
  ): Promise<VisualizationPreparationResult | null> => {
    const operationId = operationSequenceRef.current + 1;
    operationSequenceRef.current = operationId;
    foregroundOperationIdRef.current = operationId;
    const controller = new AbortController();
    controllersByOperationRef.current.set(operationId, controller);
    setPreparationState({
      phase: 'creating',
      resultId,
      attempt: 0,
      startedAt: Date.now(),
      lastCheckedAt: null,
      lastError: null,
    });

    const isActiveOperation = () => (
      !controller.signal.aborted
      && controllersByOperationRef.current.get(operationId) === controller
    );
    const clearController = () => {
      if (controllersByOperationRef.current.get(operationId) === controller) {
        controllersByOperationRef.current.delete(operationId);
      }
    };

    let visualization: CreateVisualizationResponse;
    try {
      visualization = await createVisualization(resultId, body, { signal: controller.signal });
    } catch (error) {
      const wasActiveOperation = isActiveOperation();
      clearController();
      if (controller.signal.aborted || !wasActiveOperation) {
        options.onCreateAmbiguous?.();
        return null;
      }
      const normalized = normalizeApiError(error);
      if (isAmbiguousCreateError(error)) {
        options.onCreateAmbiguous?.();
        updateForegroundPreparationState(operationId, current => ({
          ...current,
          phase: 'uncertain',
          lastCheckedAt: Date.now(),
          lastError: normalized.userMessage,
        }));
      } else {
        updateForegroundPreparationState(operationId, current => ({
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
    if (!isActiveOperation()) {
      clearController();
      deleteVisualizationKeepalive(identity.visualizationId);
      return null;
    }

    identitiesByOperationRef.current.set(operationId, identity);
    options.onCreated?.();

    if (!isVisualizationControllable(visualization.status)) {
      clearController();
      releaseSessionKeepalive(operationId, identity);
      updateForegroundPreparationState(operationId, current => ({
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
      while (isActiveOperation()) {
        updateForegroundPreparationState(operationId, current => ({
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
            !isActiveOperation()
            || identitiesByOperationRef.current.get(operationId) !== identity
          ) return null;

          options.onRefresh?.(response);
          const checkedAt = Date.now();
          if (response.status === 'ready') {
            updateForegroundPreparationState(operationId, current => ({
              ...current,
              phase: 'ready',
              lastCheckedAt: checkedAt,
              lastError: null,
            }));
            return { outcome: 'ready', readiness: response };
          }
          if (response.status === 'error') {
            releaseSessionKeepalive(operationId, identity);
            updateForegroundPreparationState(operationId, current => ({
              ...current,
              phase: 'failed',
              lastCheckedAt: checkedAt,
              lastError: 'Visualization server returned an error while preparing the session.',
            }));
            return { outcome: 'error', readiness: response };
          }
          updateForegroundPreparationState(operationId, current => ({
            ...current,
            phase: 'initializing',
            lastCheckedAt: checkedAt,
            lastError: null,
          }));
        } catch (error) {
          if (!isActiveOperation()) return null;

          const normalized = normalizeApiError(error);
          const status = normalized.status;
          if (status && TERMINAL_VISUALIZATION_READINESS_HTTP_STATUSES.has(status)) {
            releaseSessionKeepalive(operationId, identity);
            updateForegroundPreparationState(operationId, current => ({
              ...current,
              phase: 'failed',
              lastCheckedAt: Date.now(),
              lastError: normalized.userMessage,
            }));
            throw error;
          }
          updateForegroundPreparationState(operationId, current => ({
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
      clearController();
    }
  }, [releaseSessionKeepalive, updateForegroundPreparationState]);

  useEffect(() => registerVisualizationLogoutCleanup(
    closeAllVisualizationSessionsForLogout,
  ), [closeAllVisualizationSessionsForLogout]);
  useEffect(() => () => cleanupVisualizationSession(false), [cleanupVisualizationSession]);

  return {
    preparationState,
    cancelVisualizationPreparation,
    cleanupVisualizationSession,
    closeActiveVisualizationSession,
    prepareVisualizationSession,
  };
}
