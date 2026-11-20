'use client';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createChatSession, getChatSession } from '@/lib/api/chatSessions';
import { createSimulation } from '@/lib/api/simulations';
import { restoreResultArchive, RESULT_ARCHIVE_MAX_BYTES } from '@/lib/api/resultArchives';
import { getAuthSessionEpoch, subscribeAuthSessionChanged } from '@/lib/authSessionEvents';
import type { ImportedResultNavigation } from '../workbench/useResultImport';

/** A separate owned session prevents archive restoration from attaching data to an existing run. */
export function useResultArchiveRestore(onImported?: (value: ImportedResultNavigation) => void) {
  const epoch = useSyncExternalStore(subscribeAuthSessionChanged, getAuthSessionEpoch, getAuthSessionEpoch);
  const [file, setFile] = useState<File | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<ImportedResultNavigation | null>(null);
  const pending = useRef<AbortController | null>(null);
  const attempt = useRef<{ file: File; importId: string; sessionId: string | null } | null>(null);
  const latest = useRef(onImported); latest.current = onImported;
  useEffect(() => {
    pending.current?.abort(); pending.current = null; attempt.current = null; setFile(null); setBusy(false); setError(null); setSaved(null);
    return () => pending.current?.abort();
  }, [epoch]);
  const select = (next: File | null) => {
    pending.current?.abort(); pending.current = null; attempt.current = null; setBusy(false); setSaved(null); setError(null); setFile(next);
    if (next && (!next.size || next.size > RESULT_ARCHIVE_MAX_BYTES)) setError('128 MiB 이하의 보관 ZIP을 선택해 주세요.');
  };
  const restore = async () => {
    if (!file || !file.size || file.size > RESULT_ARCHIVE_MAX_BYTES || pending.current) return;
    if (saved) { latest.current?.(saved); return; }
    const controller = new AbortController(); pending.current = controller; setBusy(true); setError(null);
    const current = () => pending.current === controller && !controller.signal.aborted && getAuthSessionEpoch() === epoch;
    if (!attempt.current || attempt.current.file !== file) attempt.current = { file, importId: crypto.randomUUID(), sessionId: null };
    const record = attempt.current;
    try {
      const title = ('보관 결과 · ' + file.name).slice(0, 100);
      const session = record.sessionId ? await getChatSession(record.sessionId) : await createChatSession({ title });
      if (!current()) return;
      record.sessionId = session.sessionId;
      if (!session.linkedSimulationId) { await createSimulation({ title, chatSessionId: session.sessionId }); if (!current()) return; }
      const response = await restoreResultArchive({ importId: record.importId, sessionId: session.sessionId, title }, file, controller.signal);
      if (!current()) return;
      const navigation = { ...response, sessionId: session.sessionId }; setSaved(navigation); latest.current?.(navigation);
    } catch (cause) { if (current()) setError(cause instanceof Error ? cause.message : '보관 결과 복원을 다시 시도해 주세요.'); }
    finally { if (current()) { pending.current = null; setBusy(false); } }
  };
  return { file, busy, error, saved, select, restore };
}
