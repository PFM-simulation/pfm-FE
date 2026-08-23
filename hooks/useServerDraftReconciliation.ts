'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

interface UseServerDraftReconciliationOptions<TSnapshot, TDraft> {
  scopeKey: string;
  snapshot: TSnapshot | undefined;
  draft: TDraft;
  toDraft: (snapshot: TSnapshot) => TDraft;
  applyDraft: (draft: TDraft) => void;
}

function serializeDraft(value: unknown): string {
  return JSON.stringify(value) ?? 'undefined';
}

export function useServerDraftReconciliation<TSnapshot, TDraft>({
  scopeKey,
  snapshot,
  draft,
  toDraft,
  applyDraft,
}: UseServerDraftReconciliationOptions<TSnapshot, TDraft>) {
  const toDraftRef = useRef(toDraft);
  const applyDraftRef = useRef(applyDraft);
  toDraftRef.current = toDraft;
  applyDraftRef.current = applyDraft;

  const draftSignature = useMemo(() => serializeDraft(draft), [draft]);
  const scopeRef = useRef<string | null>(null);
  const baselineDraftSignatureRef = useRef<string | null>(null);
  const appliedServerSignatureRef = useRef<string | null>(null);
  const pendingDraftRef = useRef<TDraft | null>(null);
  const [hasConflict, setHasConflict] = useState(false);

  useEffect(() => {
    if (snapshot === undefined) return;

    const serverDraft = toDraftRef.current(snapshot);
    const serverSignature = serializeDraft(serverDraft);
    const scopeChanged = scopeRef.current !== scopeKey;
    const serverSnapshotAlreadySeen = !scopeChanged
      && appliedServerSignatureRef.current === serverSignature;

    if (serverSnapshotAlreadySeen) {
      if (pendingDraftRef.current === null) return;
      if (draftSignature !== baselineDraftSignatureRef.current && draftSignature !== serverSignature) return;

      baselineDraftSignatureRef.current = serverSignature;
      pendingDraftRef.current = null;
      setHasConflict(false);
      if (draftSignature !== serverSignature) applyDraftRef.current(serverDraft);
      return;
    }

    if (scopeChanged || baselineDraftSignatureRef.current === null) {
      scopeRef.current = scopeKey;
      baselineDraftSignatureRef.current = serverSignature;
      appliedServerSignatureRef.current = serverSignature;
      pendingDraftRef.current = null;
      setHasConflict(false);
      applyDraftRef.current(serverDraft);
      return;
    }

    if (draftSignature === baselineDraftSignatureRef.current || draftSignature === serverSignature) {
      baselineDraftSignatureRef.current = serverSignature;
      appliedServerSignatureRef.current = serverSignature;
      pendingDraftRef.current = null;
      setHasConflict(false);
      if (draftSignature !== serverSignature) applyDraftRef.current(serverDraft);
      return;
    }

    pendingDraftRef.current = serverDraft;
    appliedServerSignatureRef.current = serverSignature;
    setHasConflict(true);
  }, [draftSignature, scopeKey, snapshot]);

  const reloadServerDraft = useCallback(() => {
    const pendingDraft = pendingDraftRef.current;
    if (pendingDraft === null) return;
    const nextSignature = serializeDraft(pendingDraft);
    baselineDraftSignatureRef.current = nextSignature;
    pendingDraftRef.current = null;
    setHasConflict(false);
    applyDraftRef.current(pendingDraft);
  }, []);

  const keepLocalDraft = useCallback(() => {
    const pendingDraft = pendingDraftRef.current;
    if (pendingDraft === null) return;

    baselineDraftSignatureRef.current = serializeDraft(pendingDraft);
    pendingDraftRef.current = null;
    setHasConflict(false);
  }, []);

  const commitServerSnapshot = useCallback((
    committedSnapshot: TSnapshot,
    retainedDraft?: TDraft,
  ) => {
    const serverDraft = toDraftRef.current(committedSnapshot);
    const serverSignature = serializeDraft(serverDraft);
    scopeRef.current = scopeKey;
    baselineDraftSignatureRef.current = serverSignature;
    appliedServerSignatureRef.current = serverSignature;
    pendingDraftRef.current = null;
    setHasConflict(false);
    applyDraftRef.current(retainedDraft ?? serverDraft);
  }, [scopeKey]);

  const isSnapshotAtBaseline = useCallback((candidate: TSnapshot): boolean => {
    const baselineSignature = baselineDraftSignatureRef.current;
    if (baselineSignature === null) return false;
    return serializeDraft(toDraftRef.current(candidate)) === baselineSignature;
  }, []);

  const hasLocalChanges = baselineDraftSignatureRef.current !== null
    && draftSignature !== baselineDraftSignatureRef.current;

  return {
    commitServerSnapshot,
    hasConflict,
    hasLocalChanges,
    isSnapshotAtBaseline,
    keepLocalDraft,
    reloadServerDraft,
  };
}
