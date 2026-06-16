'use client';

import {
  useCallback,
  useEffect,
  useRef,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react';

import { getAccessToken, refreshAccessToken } from '@/lib/auth';
import {
  createVisualizationWebSocketUrl,
  getVisualization,
} from '@/lib/api/visualizations';
import { extractTrameSessionId } from '@/lib/api/labserver';
import {
  createVisualizationWebSocketError,
} from './workflowHelpers';
import type {
  VisualizationStatus,
  WorkflowStage,
  WorkflowState,
} from './workflowTypes';

interface UseVisualizationSessionOptions {
  visualizationId: string | null;
  visualizationStatus: VisualizationStatus | null;
  statusLabels: Record<string, string>;
  visualizationIdRef: MutableRefObject<string | null>;
  visualizationTriggeredRef: MutableRefObject<boolean>;
  staleVisualizationIdsRef: MutableRefObject<Set<string>>;
  setWorkflow: Dispatch<SetStateAction<WorkflowState>>;
  setVisualizationControlError: (message: string | null) => void;
  setVisualizationConnectionError: (error: unknown | null) => void;
  resetVisualizationControlState: () => void;
  isMissingVisualizationSessionError: (error: unknown) => boolean;
}

interface UseVisualizationSessionResult {
  cleanupVisualizationSession: () => void;
  clearStaleVisualizationSession: (visualizationId: string) => void;
  syncVisualizationFromServer: (visualizationId: string) => Promise<void>;
}

const VISUALIZATION_WS_RECONNECT_DELAYS = [1000, 2000, 4000] as const;

export function useVisualizationSession({
  visualizationId,
  visualizationStatus,
  statusLabels,
  visualizationIdRef,
  visualizationTriggeredRef,
  staleVisualizationIdsRef,
  setWorkflow,
  setVisualizationControlError,
  setVisualizationConnectionError,
  resetVisualizationControlState,
  isMissingVisualizationSessionError,
}: UseVisualizationSessionOptions): UseVisualizationSessionResult {
  const visualizationWsRef = useRef<WebSocket | null>(null);
  const visualizationWsRetryRef = useRef(0);
  const visualizationWsReconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const visualizationWsManualCloseRef = useRef(false);
  const vizSyncIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const visualizationSyncInFlightRef = useRef<string | null>(null);
  const visualizationSyncSeqRef = useRef(0);

  const cleanupVisualizationSession = useCallback(() => {
    if (visualizationWsReconnectTimerRef.current) {
      clearTimeout(visualizationWsReconnectTimerRef.current);
      visualizationWsReconnectTimerRef.current = null;
    }
    if (visualizationWsRef.current) {
      visualizationWsManualCloseRef.current = true;
      visualizationWsRef.current.close();
      visualizationWsRef.current = null;
    }
    if (vizSyncIntervalRef.current) {
      clearInterval(vizSyncIntervalRef.current);
      vizSyncIntervalRef.current = null;
    }
    visualizationWsRetryRef.current = 0;
    visualizationSyncInFlightRef.current = null;
    visualizationSyncSeqRef.current += 1;
  }, []);

  const clearStaleVisualizationSession = useCallback((staleVisualizationId: string) => {
    staleVisualizationIdsRef.current.add(staleVisualizationId);
    if (visualizationSyncInFlightRef.current === staleVisualizationId) {
      visualizationSyncInFlightRef.current = null;
    }
    visualizationSyncSeqRef.current += 1;
    if (visualizationIdRef.current !== staleVisualizationId) return;

    cleanupVisualizationSession();
    visualizationIdRef.current = null;
    visualizationTriggeredRef.current = false;
    resetVisualizationControlState();
    setVisualizationControlError('시각화 세션을 찾을 수 없습니다. 시각화 열기를 다시 눌러 새 세션을 생성하세요.');

    setWorkflow(prev => {
      if (prev.visualizationId !== staleVisualizationId) return prev;

      let stage: WorkflowStage = prev.stage;
      if (prev.jobStatus === 'running') stage = 'running';
      else if (prev.jobStatus === 'pending' || prev.jobStatus === 'submitted') stage = 'queued';
      else if (prev.jobStatus === 'failed') stage = 'failed';
      else if (prev.jobStatus === 'cancelled') stage = 'cancelled';
      else if (prev.jobStatus === 'completed') stage = 'completed';
      else if (prev.simulationStatus === 'running') stage = 'running';
      else if (prev.simulationStatus === 'queued') stage = 'queued';
      else if (prev.simulationStatus === 'failed') stage = 'failed';
      else if (
        prev.simulationStatus === 'completed'
        || prev.stage === 'ready'
        || prev.stage === 'visualizing'
      ) {
        stage = 'completed';
      }

      const hasResultToReopen = !!(prev.visualizableResultId || prev.resultId);

      return {
        ...prev,
        visualizationAvailability: hasResultToReopen ? 'available' : prev.visualizationAvailability,
        visualizationId: null,
        visualizationStatus: null,
        viewerUrl: null,
        websocketUrl: null,
        trameSessionId: null,
        fieldsAvailable: [],
        currentTimestep: 0,
        totalTimesteps: 0,
        stage,
        currentStep: statusLabels[stage] || prev.currentStep,
      };
    });
  }, [
    cleanupVisualizationSession,
    resetVisualizationControlState,
    setVisualizationControlError,
    setWorkflow,
    staleVisualizationIdsRef,
    statusLabels,
    visualizationIdRef,
    visualizationTriggeredRef,
  ]);

  const connectVisualizationWS = useCallback((activeVisualizationId: string) => {
    if (visualizationWsReconnectTimerRef.current) {
      clearTimeout(visualizationWsReconnectTimerRef.current);
      visualizationWsReconnectTimerRef.current = null;
    }
    if (visualizationWsRef.current) {
      visualizationWsManualCloseRef.current = true;
      visualizationWsRef.current.close();
      visualizationWsRef.current = null;
    }
    visualizationWsManualCloseRef.current = false;

    const wsUrl = createVisualizationWebSocketUrl(activeVisualizationId, {
      accessToken: getAccessToken(),
    });

    try {
      const ws = new WebSocket(wsUrl);
      visualizationWsRef.current = ws;

      ws.onopen = () => {
        visualizationWsRetryRef.current = 0;
        setVisualizationConnectionError(null);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.fieldsAvailable) {
            setWorkflow(prev => ({ ...prev, fieldsAvailable: msg.fieldsAvailable }));
          }
          if (msg.totalTimesteps) {
            setWorkflow(prev => ({ ...prev, totalTimesteps: msg.totalTimesteps }));
          }
        } catch { /* skip malformed messages */ }
      };

      ws.onclose = (ev) => {
        if (visualizationWsRef.current !== ws) return;
        visualizationWsRef.current = null;
        if (visualizationWsManualCloseRef.current) {
          visualizationWsManualCloseRef.current = false;
          return;
        }
        if (visualizationIdRef.current !== activeVisualizationId) return;
        if (ev.code === 1000) return;
        if (visualizationWsRetryRef.current >= VISUALIZATION_WS_RECONNECT_DELAYS.length) {
          console.warn('[PFM] Visualization WebSocket reconnect aborted (max retries)');
          setVisualizationConnectionError(createVisualizationWebSocketError(ev.code));
          return;
        }
        const delay = VISUALIZATION_WS_RECONNECT_DELAYS[visualizationWsRetryRef.current] ?? 4000;
        visualizationWsRetryRef.current += 1;
        visualizationWsReconnectTimerRef.current = setTimeout(async () => {
          visualizationWsReconnectTimerRef.current = null;
          if (visualizationIdRef.current !== activeVisualizationId) return;
          try {
            if (ev.code === 1008) {
              await refreshAccessToken();
            }
            connectVisualizationWS(activeVisualizationId);
          } catch (err) {
            console.warn('[PFM] Visualization WebSocket reconnect failed:', err);
            setVisualizationConnectionError(err);
          }
        }, delay);
      };
      ws.onerror = () => {
        if (visualizationWsRef.current !== ws) return;
        console.warn('[PFM] Visualization WebSocket failed');
      };
    } catch {
      console.warn('[PFM] Failed to create visualization WebSocket');
      setVisualizationConnectionError(createVisualizationWebSocketError(1013));
    }
  }, [
    setVisualizationConnectionError,
    setWorkflow,
    visualizationIdRef,
  ]);

  useEffect(() => {
    if (
      visualizationId
      && visualizationStatus !== 'failed'
      && visualizationStatus !== 'closed'
    ) {
      connectVisualizationWS(visualizationId);
    }
    return () => {
      if (visualizationWsReconnectTimerRef.current) {
        clearTimeout(visualizationWsReconnectTimerRef.current);
        visualizationWsReconnectTimerRef.current = null;
      }
      if (visualizationWsRef.current) {
        visualizationWsManualCloseRef.current = true;
        visualizationWsRef.current.close();
        visualizationWsRef.current = null;
      }
      visualizationWsRetryRef.current = 0;
    };
  }, [connectVisualizationWS, visualizationId, visualizationStatus]);

  const syncVisualizationFromServer = useCallback(async (activeVisualizationId: string) => {
    if (staleVisualizationIdsRef.current.has(activeVisualizationId)) return;
    if (visualizationIdRef.current !== activeVisualizationId) return;
    if (visualizationSyncInFlightRef.current === activeVisualizationId) return;

    const requestSeq = ++visualizationSyncSeqRef.current;
    visualizationSyncInFlightRef.current = activeVisualizationId;

    try {
      const data = await getVisualization(activeVisualizationId);
      if (requestSeq !== visualizationSyncSeqRef.current) return;
      if (staleVisualizationIdsRef.current.has(activeVisualizationId)) return;
      if (visualizationIdRef.current !== activeVisualizationId) return;

      setWorkflow(prev => ({
        ...prev,
        visualizationStatus: data.status ?? prev.visualizationStatus,
        viewerUrl: data.viewerUrl ?? prev.viewerUrl,
        websocketUrl: data.websocketUrl ?? prev.websocketUrl,
        trameSessionId: data.viewerUrl ? extractTrameSessionId(data.viewerUrl) : prev.trameSessionId,
        fieldsAvailable: Array.isArray(data.fieldsAvailable) && data.fieldsAvailable.length > 0
          ? data.fieldsAvailable
          : prev.fieldsAvailable,
        currentTimestep: typeof data.currentTimestep === 'number' ? data.currentTimestep : prev.currentTimestep,
        totalTimesteps: typeof data.totalTimesteps === 'number' ? data.totalTimesteps : prev.totalTimesteps,
      }));
    } catch (err) {
      if (requestSeq !== visualizationSyncSeqRef.current) return;
      if (isMissingVisualizationSessionError(err)) {
        clearStaleVisualizationSession(activeVisualizationId);
        return;
      }
      console.warn('[PFM] Visualization sync failed:', err);
    } finally {
      if (visualizationSyncInFlightRef.current === activeVisualizationId) {
        visualizationSyncInFlightRef.current = null;
      }
    }
  }, [
    clearStaleVisualizationSession,
    isMissingVisualizationSessionError,
    setWorkflow,
    staleVisualizationIdsRef,
    visualizationIdRef,
  ]);

  useEffect(() => {
    if (vizSyncIntervalRef.current) {
      clearInterval(vizSyncIntervalRef.current);
      vizSyncIntervalRef.current = null;
    }

    if (!visualizationId) return;
    if (visualizationStatus === 'failed' || visualizationStatus === 'closed') return;

    void syncVisualizationFromServer(visualizationId);
    vizSyncIntervalRef.current = setInterval(() => {
      void syncVisualizationFromServer(visualizationId);
    }, 7000);

    return () => {
      if (vizSyncIntervalRef.current) {
        clearInterval(vizSyncIntervalRef.current);
        vizSyncIntervalRef.current = null;
      }
    };
  }, [syncVisualizationFromServer, visualizationId, visualizationStatus]);

  useEffect(() => cleanupVisualizationSession, [cleanupVisualizationSession]);

  return {
    cleanupVisualizationSession,
    clearStaleVisualizationSession,
    syncVisualizationFromServer,
  };
}
