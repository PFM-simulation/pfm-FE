'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createViewerSnapshot, deleteViewerSnapshot, getViewerSnapshot, listViewerSnapshots, updateViewerSnapshot,
  type ViewerSnapshot, type ViewerSnapshotSummary, type ViewerWorkspaceSelection } from '@/lib/api/workbenchState';
import { getAuthSessionEpoch, subscribeAuthSessionChanged } from '@/lib/authSessionEvents';
import type { ViewerWorkspaceCapture } from './ViewerWorkspaceContext';

interface Options {
  preload?: boolean;
  entrySessionId?: string | null;
  selection: (capture: ViewerWorkspaceCapture) => ViewerWorkspaceSelection | null;
  restore: (selection: ViewerWorkspaceSelection, key: string, fromEntry?: boolean) => void;
}
export interface ViewerSnapshotsController {
  accountEpoch: number;
  items: ViewerSnapshotSummary[];
  busy: boolean;
  message: string | null;
  load: () => Promise<boolean>;
  create: (name: string, capture: ViewerWorkspaceCapture) => Promise<boolean>;
  update: (item: ViewerSnapshotSummary, capture: ViewerWorkspaceCapture) => Promise<boolean>;
  remove: (item: ViewerSnapshotSummary) => Promise<boolean>;
  open: (item: ViewerSnapshotSummary) => Promise<boolean>;
  dismiss: () => void;
}

/** Lazy metadata list; source validation is reserved for explicit saves/opens. */
export function useViewerSnapshots(options: Options): ViewerSnapshotsController {
  const epoch = useSyncExternalStore(subscribeAuthSessionChanged, getAuthSessionEpoch, getAuthSessionEpoch);
  const latest = useRef(options); latest.current = options;
  const active = useRef<AbortController | null>(null);
  const [state, setState] = useState<{ epoch: number; items: ViewerSnapshotSummary[] }>({ epoch, items: [] });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const dismiss = useCallback(() => { active.current?.abort(); active.current = null; setBusy(false); setMessage(null); setState({ epoch, items: [] }); }, [epoch]);
  useEffect(() => { dismiss(); return () => active.current?.abort(); }, [dismiss]);
  const run = useCallback(async (operation: (signal: AbortSignal, current: () => boolean) => Promise<void>): Promise<boolean> => {
    if (active.current || getAuthSessionEpoch() !== epoch) return false;
    const controller = new AbortController(); active.current = controller;
    const current = () => !controller.signal.aborted && getAuthSessionEpoch() === epoch;
    setBusy(true); setMessage(null);
    try { await operation(controller.signal, current); return current(); }
    catch (error) { if (current()) setMessage(error instanceof Error ? error.message : '저장한 보기를 다시 확인해 주세요.'); return false; }
    finally { if (active.current === controller) { active.current = null; if (current()) setBusy(false); } }
  }, [epoch]);
  const selection = (capture: ViewerWorkspaceCapture) => {
    const value = latest.current.selection(capture);
    if (!value) throw new Error('결과 화면이 준비되면 다시 저장해 주세요.');
    return value;
  };
  const readSnapshot = useCallback(async (item: ViewerSnapshotSummary, signal: AbortSignal, current: () => boolean, fromEntry = false) => {
    const response = await getViewerSnapshot(item.snapshotId, signal);
    if (!current() || (fromEntry && latest.current.entrySessionId !== item.sessionId)) return;
    if (response.status !== 'current' || !response.selection) throw new Error(response.message ?? '원본을 확인한 뒤 저장한 보기를 다시 열어 주세요.');
    if ((item.sessionId && item.sessionId !== response.selection.sessionId)
      || (item.jobId && item.jobId !== response.selection.jobId)) {
      throw new Error('저장한 실행이 변경되었습니다. 목록을 다시 열어 주세요.');
    }
    const key = `${epoch}:snapshot:${response.snapshotId}:${response.revision}:${Date.now()}`;
    latest.current.restore(response.selection, key, fromEntry);
  }, [epoch]);
  const load = useCallback((entrySessionId?: string | null) => run(async (signal, current) => {
    const response = await listViewerSnapshots(signal);
    if (!current()) return;
    setState({ epoch, items: response.items });
    if (!entrySessionId || latest.current.entrySessionId !== entrySessionId) return;
    const item = response.items.find(entry => entry.sessionId === entrySessionId);
    if (item) await readSnapshot(item, signal, current, true);
  }), [run, epoch, readSnapshot]);
  // Only the first list request for this account can restore the incoming URL.
  useEffect(() => { if (options.preload) void load(latest.current.entrySessionId); }, [load, options.preload]);
  const upsert = (item: ViewerSnapshot) => setState(previous => ({ epoch,
    items: [{ ...(options.preload && item.selection ? { sessionId: item.selection.sessionId, jobId: item.selection.jobId } : {}),
      snapshotId: item.snapshotId, name: item.name, revision: item.revision, updatedAt: item.updatedAt },
      ...(previous.epoch === epoch ? previous.items.filter(old => old.snapshotId !== item.snapshotId) : [])]
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
  }));
  return {
    accountEpoch: epoch, items: state.epoch === epoch ? state.items : [], busy: state.epoch === epoch && busy, message: state.epoch === epoch ? message : null, dismiss,
    load: () => load(),
    create: (name, capture) => run(async (signal, current) => {
      const response = await createViewerSnapshot(name.trim(), selection(capture), signal);
      if (current()) upsert(response);
    }),
    update: (item, capture) => run(async (signal, current) => {
      const response = await updateViewerSnapshot(item.snapshotId, item.revision, item.name, selection(capture), signal);
      if (current()) upsert(response);
    }),
    remove: item => run(async (signal, current) => {
      await deleteViewerSnapshot(item.snapshotId, item.revision, signal);
      if (current()) setState(previous => ({ epoch, items: previous.items.filter(old => old.snapshotId !== item.snapshotId) }));
    }),
    open: item => run((signal, current) => readSnapshot(item, signal, current)),
  };
}
