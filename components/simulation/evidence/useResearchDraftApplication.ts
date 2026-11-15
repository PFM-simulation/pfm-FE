'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { applyResearchDraft, getResearchDraft, type ResearchDraftStatus } from '@/lib/api/researchDrafts';
import { getSimulation, type SimulationDetail } from '@/lib/api/simulations';
import { getAuthSessionEpoch, subscribeAuthSessionChanged } from '@/lib/authSessionEvents';

interface Options {
  sessionId: string;
  messageId: string;
  sourceSnapshotSha256: string | null;
  currentStateKey: string;
  currentSnapshotFingerprint?: string | null;
  blocked: boolean;
  acquireLock: (messageId: string) => (() => void) | null;
  onApplied: (detail: SimulationDetail, messageId: string) => void;
}

/** Applies one stored proposal with an optimistic state guard; uncertain writes are reconciled by reads. */
export function useResearchDraftApplication(options: Options) {
  const epoch = useSyncExternalStore(subscribeAuthSessionChanged, getAuthSessionEpoch, getAuthSessionEpoch);
  const scope = JSON.stringify([options.sessionId, options.messageId, options.sourceSnapshotSha256, options.currentStateKey, epoch]);
  const latest = useRef(options); latest.current = options;
  const currentScope = useRef(scope); currentScope.current = scope;
  const [state, setState] = useState<{ scope: string; draft: ResearchDraftStatus | null; error: boolean; loading: boolean; applying: boolean } | null>(null);
  const active = useRef<AbortController | null>(null);
  const applying = useRef(false);
  const lockRelease = useRef<(() => void) | null>(null);
  const release = useCallback(() => { lockRelease.current?.(); lockRelease.current = null; }, []);
  const cancel = useCallback(() => { active.current?.abort(); applying.current = false; release(); }, [release]);

  const load = useCallback(async () => {
    if (applying.current || !latest.current.sourceSnapshotSha256) return;
    active.current?.abort();
    const controller = new AbortController(); active.current = controller;
    const requestScope = currentScope.current;
    const request = latest.current;
    const current = () => !controller.signal.aborted && currentScope.current === requestScope && getAuthSessionEpoch() === epoch;
    setState({ scope: requestScope, draft: null, error: false, loading: true, applying: false });
    try {
      const draft = await getResearchDraft(request.sessionId, request.messageId, controller.signal);
      if (!current()) return;
      if (draft.status !== 'not_available' && draft.parameterSnapshotSha256 !== request.sourceSnapshotSha256) throw new Error('Draft evidence binding changed.');
      // A closed panel or disconnected client may have missed a committed apply.
      // Reconcile by reads, while leaving any in-progress local editing alone.
      if (draft.status === 'applied' && draft.simulationId && !latest.current.blocked
        && request.currentSnapshotFingerprint !== undefined && request.currentSnapshotFingerprint !== draft.appliedSnapshotFingerprint) {
        const detail = await getSimulation(draft.simulationId, { signal: controller.signal });
        if (!current()) return;
        if (detail.chatSessionId !== request.sessionId || detail.executionPreparation?.snapshotFingerprint !== draft.appliedSnapshotFingerprint) throw new Error('Applied snapshot changed.');
        setState({ scope: requestScope, draft, error: false, loading: false, applying: false });
        if (!latest.current.blocked) request.onApplied(detail, request.messageId);
        return;
      }
      setState({ scope: requestScope, draft, error: false, loading: false, applying: false });
    } catch { if (current()) setState({ scope: requestScope, draft: null, error: true, loading: false, applying: false }); }
  }, [epoch]);

  useEffect(() => { cancel(); setState(null); void load(); return cancel; }, [scope, cancel, load]);
  const wasBlocked = useRef(options.blocked);
  useEffect(() => {
    const previouslyBlocked = wasBlocked.current; wasBlocked.current = options.blocked;
    if (options.blocked && applying.current) { cancel(); setState(null); }
    else if (previouslyBlocked && !options.blocked) void load();
  }, [options.blocked, cancel, load]);

  const apply = useCallback(async () => {
    const request = latest.current;
    const approved = state?.scope === currentScope.current ? state.draft : null;
    if (applying.current || request.blocked || approved?.status !== 'available'
      || !approved.expectedStateSha256 || approved.parameterSnapshotSha256 !== request.sourceSnapshotSha256) return;
    const releaseLock = request.acquireLock(request.messageId);
    if (!releaseLock) return;
    lockRelease.current = releaseLock;
    applying.current = true;
    active.current?.abort();
    const controller = new AbortController(); active.current = controller;
    const requestScope = currentScope.current;
    const current = () => !controller.signal.aborted && currentScope.current === requestScope
      && getAuthSessionEpoch() === epoch && !latest.current.blocked;
    setState({ scope: requestScope, draft: approved, loading: false, applying: true, error: false });
    try {
      const detail = await applyResearchDraft(request.sessionId, request.messageId, {
        parameterSnapshotSha256: approved.parameterSnapshotSha256!, expectedStateSha256: approved.expectedStateSha256,
      }, controller.signal);
      if (!current()) return;
      const status = await getResearchDraft(request.sessionId, request.messageId, controller.signal);
      if (!current()) return;
      if (status.status !== 'applied' || status.parameterSnapshotSha256 !== request.sourceSnapshotSha256
        || status.simulationId !== detail.simulationId
        || detail.executionPreparation?.snapshotFingerprint !== status.appliedSnapshotFingerprint) throw new Error('Applied snapshot changed.');
      setState({ scope: requestScope, draft: status, loading: false, applying: false, error: false });
      request.onApplied(detail, request.messageId);
    } catch {
      if (!current()) return;
      // A dropped response is not proof that the write failed. Never repeat the POST automatically.
      try {
        const status = await getResearchDraft(request.sessionId, request.messageId, controller.signal);
        if (!current()) return;
        if (status.status === 'applied' && status.simulationId && status.parameterSnapshotSha256 === request.sourceSnapshotSha256) {
          const detail = await getSimulation(status.simulationId, { signal: controller.signal });
          if (!current()) return;
          if (detail.chatSessionId !== request.sessionId || detail.executionPreparation?.snapshotFingerprint !== status.appliedSnapshotFingerprint) throw new Error('Applied snapshot changed.');
          request.onApplied(detail, request.messageId);
          if (current()) setState({ scope: requestScope, draft: status, loading: false, applying: false, error: false });
        } else setState({ scope: requestScope, draft: status, loading: false, applying: false, error: true });
      } catch { if (current()) setState({ scope: requestScope, draft: null, loading: false, applying: false, error: true }); }
    } finally {
      if (lockRelease.current === releaseLock) release();
      if (active.current === controller) applying.current = false;
    }
  }, [state, epoch, release]);

  const visible = state?.scope === scope;
  return { draft: visible ? state.draft : null, loading: visible && state.loading, error: visible && state.error,
    applying: visible && state.applying, load, apply };
}
