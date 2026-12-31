'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { getAuthSessionEpoch, subscribeAuthSessionChanged } from '@/lib/authSessionEvents';
import { getViewerSnapshot, type ViewerWorkspaceSelection } from '@/lib/api/workbenchState';
import type { ViewerWorkspaceCapture, ViewerWorkspaceController } from './ViewerWorkspaceContext';
import { useViewerSnapshots } from './useViewerSnapshots';

interface Options {
  sessionTitle?: string;
  entrySessionId?: string | null;
  initialSnapshotId?: string | null;
  sessionId: string | null;
  simulationId: string | null;
  ready: boolean;
  navigate: (sessionId: string) => void;
  open: (selection: ViewerWorkspaceSelection, isCurrent: () => boolean) => Promise<void>;
}

/** Owns server persistence and cancels replies at the authentication boundary. No credentials or private state in browser storage. */
export function useViewerWorkspace(options: Options) {
  const epoch = useSyncExternalStore(subscribeAuthSessionChanged, getAuthSessionEpoch, getAuthSessionEpoch);
  const latest = useRef(options); latest.current = options;
  const active = useRef<AbortController | null>(null);
  const restoringKey = useRef<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pending, setPending] = useState<{ epoch: number; selection: ViewerWorkspaceSelection; key: string } | null>(null);
  const [restored, setRestored] = useState<ViewerWorkspaceController['restored']>(null);
  const queueRestoration = useCallback((selection: ViewerWorkspaceSelection, key: string) => {
    restoringKey.current = key;
    setPending({ epoch, selection, key });
  }, [epoch]);
  const buildSelection = useCallback(({ jobId, frame, tools, indexRegion, camera }: ViewerWorkspaceCapture): ViewerWorkspaceSelection | null => {
    const owner = latest.current;
    if (!owner.ready || !owner.sessionId || !owner.simulationId) return null;
    return { sessionId: owner.sessionId, simulationId: owner.simulationId, jobId,
      frame: { resultId: frame.resultId, fieldName: frame.fieldName, outputTimestep: frame.outputTimestep,
        arrayAssociation: frame.arrayAssociation, component: frame.component,
        expectedContentVersion: frame.contentVersion, expectedPhysicalTime: frame.physicalTime },
      tools: tools.map(({ source, ...tool }) => ({ ...tool, sourceInstanceId: source.kind === 'analysis' ? source.instanceId : null })),
      indexRegion, ...(camera === undefined ? {} : { camera }),
    };
  }, []);
  const snapshots = useViewerSnapshots({
    preload: true,
    selection: buildSelection,
    entrySessionId: options.initialSnapshotId ? null : options.entrySessionId,
    restore: (selection, key, fromEntry) => {
      if (fromEntry && active.current?.signal.aborted) return;
      active.current?.abort();
      setLoading(false);
      setMessage(null);
      queueRestoration(selection, key);
      if (!fromEntry) latest.current.navigate(selection.sessionId);
    },
  });

  // An explicit snapshot link takes precedence over a saved session view.
  useEffect(() => {
    restoringKey.current = null;
    setRestored(null); setPending(null); setSaving(false); setMessage(null);
    const controller = new AbortController();
    active.current = controller;
    const snapshotId = latest.current.initialSnapshotId;
    setLoading(!!snapshotId);
    if (snapshotId) {
      void getViewerSnapshot(snapshotId, controller.signal).then(snapshot => {
        if (controller.signal.aborted || getAuthSessionEpoch() !== epoch) return;
        if (snapshot.status !== 'current' || !snapshot.selection) throw new Error(snapshot.message ?? '저장한 작업의 원본을 확인해 주세요.');
        queueRestoration(snapshot.selection, `${epoch}:link:${snapshot.snapshotId}`);
        latest.current.navigate(snapshot.selection.sessionId);
      }).catch(error => {
        if (!controller.signal.aborted && getAuthSessionEpoch() === epoch) setMessage(error instanceof Error ? error.message : '저장한 작업을 다시 확인해 주세요.');
      }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }
    return () => { restoringKey.current = null; active.current = null; controller.abort(); };
  }, [epoch, queueRestoration]);
  useEffect(() => {
    if (!pending || pending.epoch !== epoch || restoringKey.current !== pending.key || !options.ready
      || pending.selection.sessionId !== options.sessionId || pending.selection.simulationId !== options.simulationId) return;
    setPending(null);
    setRestored({ key: pending.key, selection: pending.selection });
    const isCurrent = () => getAuthSessionEpoch() === epoch && restoringKey.current === pending.key;
    void latest.current.open(pending.selection, isCurrent).then(() => {
      if (isCurrent()) setMessage('저장한 결과를 선택했습니다. 원본 확인 후 분석 설정을 복원합니다.');
    }).catch(error => {
      if (isCurrent()) { setRestored(null); setMessage(error instanceof Error ? error.message : '저장한 결과를 다시 열어 주세요.'); }
    });
  }, [pending, epoch, options.ready, options.sessionId, options.simulationId]);
  const savedItem = snapshots.items.find(item => item.sessionId === options.sessionId);
  const save: ViewerWorkspaceController['save'] = async (jobId, frame, tools, indexRegion, camera) => {
    if (saving || snapshots.busy || !options.sessionId) return;
    const title = options.sessionTitle?.trim() || `${frame.fieldName} · 출력 ${frame.outputTimestep}`;
    const name = Array.from(title).slice(0, 100).join('');
    const capture = { jobId, frame, tools, indexRegion, camera };
    setSaving(true); setMessage(null);
    const success = savedItem
      ? await snapshots.update({ ...savedItem, name }, capture)
      : await snapshots.create(name, capture);
    if (getAuthSessionEpoch() !== epoch) return;
    if (success) setMessage(`‘${name}’ 작업을 저장했습니다. ${frame.fieldName} · 타임스텝 ${frame.outputTimestep}`);
    setSaving(false);
  };
  const dismissRestoration = useCallback(() => {
    restoringKey.current = null;
    active.current?.abort(); setLoading(false); setPending(null); setRestored(null);
  }, []);
  // Only a deliberate tree click may restore a saved view. The default
  // session on page entry and other jobs in that session stay independent.
  const selectFromTree = async (sessionId: string, jobId: string | null, selectDefault: (restoreFailed: boolean) => void) => {
    const item = snapshots.items.find(entry => entry.sessionId === sessionId && (jobId === null || entry.jobId === jobId));
    dismissRestoration();
    if (!item) return selectDefault(false);
    if (await snapshots.open(item)) return;
    if (active.current && getAuthSessionEpoch() === epoch) selectDefault(true);
  };
  return { loading, dismissRestoration, selectFromTree, controller: {
    ready: !loading && !snapshots.busy && options.ready && !!options.sessionId && !!options.simulationId,
    saved: !!savedItem, sessionTitle: options.sessionTitle, saving, message: snapshots.message ?? message,
    loading, restored: restored?.key.startsWith(`${epoch}:`) ? restored : null, save, snapshots,
  } satisfies ViewerWorkspaceController };
}
