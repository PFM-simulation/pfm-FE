'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { getAuthSessionEpoch, subscribeAuthSessionChanged } from '@/lib/authSessionEvents';
import { ResearchFileError, getResearchInput, importResearchInput, listResearchInputs, type ResearchInputDetail, type ResearchInputSummary, type ResearchSelection } from '@/lib/api/researchInputs';

/** Session-owned imports and one-message selection, with account/request cancellation. */
export function useResearchInputs(sessionId: string | null, enabled: boolean) {
  const epoch = useSyncExternalStore(subscribeAuthSessionChanged, getAuthSessionEpoch, getAuthSessionEpoch);
  const [items, setItems] = useState<ResearchInputSummary[]>([]);
  const [detail, setDetail] = useState<ResearchInputDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorKind, setErrorKind] = useState<'format' | 'size' | 'request' | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [owner, setOwner] = useState<{ sessionId: string; epoch: number } | null>(null);
  const [selectionState, setSelectionState] = useState<{ sessionId: string; epoch: number; selection: ResearchSelection } | null>(null);
  const active = useRef<AbortController | null>(null);
  const identity = useRef({ sessionId, epoch, enabled });
  identity.current = { sessionId, epoch, enabled };
  const selection = enabled && selectionState?.sessionId === sessionId && selectionState.epoch === epoch ? selectionState.selection : null;

  useEffect(() => {
    active.current?.abort();
    setItems([]); setDetail(null); setLoaded(false); setErrorKind(null); setLoading(false); setSelectionState(null); setOwner(null);
    return () => active.current?.abort();
  }, [sessionId, epoch, enabled]);

  const request = useCallback(async (action: (signal: AbortSignal, isCurrent: () => boolean) => Promise<void>) => {
    if (!enabled || !sessionId) return;
    active.current?.abort();
    const controller = new AbortController(); active.current = controller;
    const isCurrent = () => !controller.signal.aborted && identity.current.sessionId === sessionId
      && identity.current.epoch === epoch && identity.current.enabled && getAuthSessionEpoch() === epoch;
    setOwner({ sessionId, epoch }); setLoading(true); setErrorKind(null);
    try {
      await action(controller.signal, isCurrent);
    } catch (err) {
      if (isCurrent()) {
        const invalidPackage = err instanceof Error && 'code' in err && err.code === 'RESEARCH_INPUT_INVALID';
        setErrorKind(err instanceof ResearchFileError ? err.kind : invalidPackage ? 'format' : 'request');
      }
    }
    finally { if (isCurrent()) setLoading(false); }
  }, [sessionId, epoch, enabled]);

  const load = useCallback(() => request(async (signal, isCurrent) => {
    const result = await listResearchInputs(sessionId!, signal);
    if (isCurrent()) { setItems(result); setLoaded(true); }
  }), [request, sessionId]);

  const inspect = useCallback((analysisId: string | null) => {
    setDetail(null);
    if (!analysisId) { active.current?.abort(); setLoading(false); setErrorKind(null); return; }
    void request(async (signal, isCurrent) => {
      const result = await getResearchInput(sessionId!, analysisId, signal);
      if (isCurrent()) setDetail(result);
    });
  }, [request, sessionId]);

  const importFile = useCallback((file: File) => request(async (signal, isCurrent) => {
    setDetail(null);
    const summary = await importResearchInput(sessionId!, file, signal);
    if (!isCurrent()) return;
    setItems(previous => [...previous.filter(item => item.analysisId !== summary.analysisId), summary]);
    setLoaded(true);
    const result = await getResearchInput(sessionId!, summary.analysisId, signal);
    if (result.summary.contentSha256 !== summary.contentSha256) throw new Error('Imported research hash mismatch.');
    if (isCurrent()) setDetail(result);
  }), [request, sessionId]);

  const select = useCallback((next: ResearchSelection | null) => {
    setSelectionState(next && enabled && sessionId ? {
      sessionId, epoch: getAuthSessionEpoch(), selection: { ...next, claimIds: [...next.claimIds] },
    } : null);
  }, [sessionId, enabled]);
  const accepted = useCallback((sent: ResearchSelection | null) => {
    setSelectionState(previous => previous?.selection === sent ? null : previous);
  }, []);

  const visible = enabled && owner?.sessionId === sessionId && owner?.epoch === epoch;
  return { items: visible ? items : [], detail: visible ? detail : null, loading: visible && loading, error: visible && !!errorKind, errorKind: visible ? errorKind : null,
    loaded: visible && loaded, selection, load, inspect, importFile, select, accepted, hasSession: !!sessionId };
}
