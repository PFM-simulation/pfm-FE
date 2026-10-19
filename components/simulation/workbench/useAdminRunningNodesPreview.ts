'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { getAdminSimulationRunningNodes } from '@/lib/api/admin';

type PreviewStatus = 'idle' | 'loading' | 'ready' | 'error';

interface PreviewState {
  key: string;
  status: PreviewStatus;
  nodes: string[];
}

interface UseAdminRunningNodesPreviewOptions {
  simulationId: string | null;
  ownerUserId: string | null;
  enabled: boolean;
}

/** Loads an administrator's current Simulation nodes only when its PC info preview opens. */
export function useAdminRunningNodesPreview({
  simulationId,
  ownerUserId,
  enabled,
}: UseAdminRunningNodesPreviewOptions) {
  const requestRef = useRef<AbortController | null>(null);
  const [state, setState] = useState<PreviewState>({ key: '', status: 'idle', nodes: [] });
  const key = `${ownerUserId ?? ''}:${simulationId ?? ''}`;

  useEffect(() => () => {
    requestRef.current?.abort();
    requestRef.current = null;
  }, [key, enabled]);

  const load = useCallback(() => {
    if (!enabled || !simulationId || !ownerUserId || requestRef.current) return;
    const controller = new AbortController();
    requestRef.current = controller;
    setState({ key, status: 'loading', nodes: [] });
    void getAdminSimulationRunningNodes(simulationId, ownerUserId, { signal: controller.signal })
      .then(nodes => {
        if (!controller.signal.aborted) setState({ key, status: 'ready', nodes });
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ key, status: 'error', nodes: [] });
      })
      .finally(() => {
        if (requestRef.current === controller) requestRef.current = null;
      });
  }, [enabled, key, ownerUserId, simulationId]);

  const currentState = state.key === key ? state : { status: 'idle' as const, nodes: [] };
  return { load, status: currentState.status, nodes: currentState.nodes };
}
