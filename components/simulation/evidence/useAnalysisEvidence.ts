'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { getAnalysisEvidence, type AnalysisEvidence, type AnalysisEvidenceSource } from '@/lib/api/analysisEvidence';
import { getAuthSessionEpoch, subscribeAuthSessionChanged } from '@/lib/authSessionEvents';

export type EvidenceTab = 'source' | 'method' | 'reference';
interface EvidenceRequest { sessionId: string; messageId: string; epoch: number }

/** Account/session epochs and request identity fence all late metadata responses and navigation. */
export function useAnalysisEvidence(sessionId: string | null, navigate: (source: AnalysisEvidenceSource, isCurrent: () => boolean) => Promise<void>, reveal: () => void) {
  const epoch = useSyncExternalStore(subscribeAuthSessionChanged, getAuthSessionEpoch, getAuthSessionEpoch);
  const [request, setRequest] = useState<EvidenceRequest | null>(null);
  const [data, setData] = useState<AnalysisEvidence | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [opening, setOpening] = useState(false);
  const [tab, setTab] = useState<EvidenceTab>('source');
  const [sourceIndex, setSourceIndex] = useState(0);
  const [navigation, setNavigation] = useState<{ sessionId: string; epoch: number; source: AnalysisEvidenceSource } | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const restoreFocus = useCallback(() => { if (opener.current?.isConnected) opener.current.focus(); }, []);
  const clearNavigation = useCallback(() => setNavigation(null), []);
  const active = useRef<EvidenceRequest | null>(null);
  const abort = useRef<AbortController | null>(null);
  const current = !!request && request.sessionId === sessionId && request.epoch === epoch;
  const close = useCallback(() => { active.current = null; abort.current?.abort(); setRequest(null); setData(null); setError(null); setLoading(false); setOpening(false); restoreFocus(); }, [restoreFocus]);
  useEffect(() => { close(); setNavigation(null); return () => { active.current = null; abort.current?.abort(); }; }, [sessionId, epoch, close]);
  const read = useCallback(async (next: EvidenceRequest) => {
    abort.current?.abort(); const controller = new AbortController(); abort.current = controller;
    active.current = next; setRequest(next); setData(null); setError(null); setLoading(true);
    try { const response = await getAnalysisEvidence(next.sessionId, next.messageId, controller.signal);
      if (active.current === next && !controller.signal.aborted && getAuthSessionEpoch() === next.epoch) setData(response);
    } catch (cause) { if (active.current === next && !controller.signal.aborted) setError(cause instanceof Error ? cause.message : '근거 연결을 다시 확인해 주세요.'); }
    finally { if (active.current === next && !controller.signal.aborted) setLoading(false); }
  }, []);
  const open = useCallback((messageId: string, initialTab: EvidenceTab = 'source') => {
    if (!sessionId) return;
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setTab(initialTab); setSourceIndex(0); setOpening(false); reveal();
    void read({ sessionId, messageId, epoch: getAuthSessionEpoch() });
  }, [sessionId, read, reveal]);
  const refresh = useCallback(() => { if (current && request) void read({ ...request }); }, [current, request, read]);
  const openFrame = useCallback(async () => {
    if (!current || !request || data?.status !== 'current' || opening || !data.sources[sourceIndex]) return;
    const expected = data.sources[sourceIndex]; const operation = request;
    const controller = new AbortController(); abort.current?.abort(); abort.current = controller;
    setOpening(true); setError(null);
    try {
      const checked = await getAnalysisEvidence(operation.sessionId, operation.messageId, controller.signal);
      if (active.current !== operation || controller.signal.aborted || getAuthSessionEpoch() !== operation.epoch) return;
      setData(checked);
      if (checked.status !== 'current' || checked.evidenceId !== data.evidenceId
        || JSON.stringify(checked.sources[sourceIndex]) !== JSON.stringify(expected)) return;
      const isCurrent = () => active.current === operation && !controller.signal.aborted && getAuthSessionEpoch() === operation.epoch;
      setNavigation({ sessionId: operation.sessionId, epoch: operation.epoch, source: expected });
      await navigate(expected, isCurrent);
      if (active.current === operation && getAuthSessionEpoch() === operation.epoch) close();
    } catch (cause) { if (active.current === operation && !controller.signal.aborted) { setData(null); setNavigation(null); setError(cause instanceof Error ? cause.message : '분석한 출력 연결을 확인해 주세요.'); } }
    finally { if (active.current === operation) setOpening(false); }
  }, [current, request, data, opening, sourceIndex, navigate, close]);
  return { isOpen: current, request: current ? request : null, data: current ? data : null,
    error: current ? error : null, loading: current && loading, opening: current && opening,
    tab, setTab, sourceIndex, setSourceIndex, open, close, refresh, openFrame, restoreFocus, clearNavigation,
    navigationTarget: navigation?.sessionId === sessionId && navigation.epoch === epoch ? navigation.source : null };
}
