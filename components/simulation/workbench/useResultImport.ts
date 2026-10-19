'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createChatSession, getChatSession } from '@/lib/api/chatSessions';
import { createSimulation } from '@/lib/api/simulations';
import { importResult, type ResultImportResponse } from '@/lib/api/resultImports';
import { getAuthSessionEpoch, subscribeAuthSessionChanged } from '@/lib/authSessionEvents';
import { canImportVtkSeries, prepareVtkResultImport } from '../viewer/localVtkImport';
import type { LocalVtkSeries } from '../viewer/localVtkSeries';

export type ImportedResultNavigation = ResultImportResponse & { sessionId: string };
interface Options {
  series: LocalVtkSeries;
  sessionId?: string | null;
  onImported?: (result: ImportedResultNavigation) => void;
}

/** Owns upload retries, session linkage and account-bound cancellation; never submits a solver job. */
export function useResultImport({ series, sessionId = null, onImported }: Options) {
  const epoch = useSyncExternalStore(subscribeAuthSessionChanged, getAuthSessionEpoch, getAuthSessionEpoch);
  const pending = useRef(false);
  const abort = useRef<AbortController | null>(null);
  const identity = useRef<{ series: LocalVtkSeries; epoch: number; sessionId: string | null; targetSessionId: string | null; importId: string } | null>(null);
  const latest = useRef({ series, sessionId, onImported }); latest.current = { series, sessionId, onImported };
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<ImportedResultNavigation | null>(null);
  useEffect(() => {
    abort.current?.abort(); pending.current = false; identity.current = null;
    setSaving(false); setError(null); setSaved(null);
    return () => abort.current?.abort();
  }, [series, sessionId, epoch]);

  const save = useCallback(async () => {
    if (pending.current || !canImportVtkSeries(series)) return;
    if (saved) { latest.current.onImported?.(saved); return; }
    pending.current = true; setSaving(true); setError(null);
    const controller = new AbortController(); abort.current = controller;
    const current = () => !controller.signal.aborted && getAuthSessionEpoch() === epoch
      && latest.current.series === series && latest.current.sessionId === sessionId;
    try {
      const payload = await prepareVtkResultImport(series, controller.signal);
      if (!current()) return;
      if (!identity.current || identity.current.series !== series || identity.current.epoch !== epoch || identity.current.sessionId !== sessionId) {
        identity.current = { series, epoch, sessionId, targetSessionId: sessionId, importId: crypto.randomUUID() };
      }
      const attempt = identity.current;
      const title = series.frames[0].name.split('/').pop()!.slice(0, 100);
      const session = attempt.targetSessionId
        ? await getChatSession(attempt.targetSessionId)
        : await createChatSession({ title: 'VTK · ' + title });
      if (!current()) return;
      attempt.targetSessionId = session.sessionId;
      if (!session.linkedSimulationId) {
        await createSimulation({ title: 'VTK · ' + title, chatSessionId: session.sessionId });
        if (!current()) return;
      }
      const result = await importResult({ importId: attempt.importId, sessionId: session.sessionId, title, frames: payload.frames }, payload.files, controller.signal);
      if (!current()) return;
      const navigation = { ...result, sessionId: session.sessionId };
      setSaved(navigation); latest.current.onImported?.(navigation);
    } catch (cause) {
      if (current()) setError(cause instanceof Error ? cause.message : '업로드 결과 저장을 다시 시도해 주세요.');
    } finally {
      if (current()) { pending.current = false; setSaving(false); }
    }
  }, [series, sessionId, epoch, saved]);
  return { supported: canImportVtkSeries(series), saving, error, saved, save };
}
