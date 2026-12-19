'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { getAuthSessionEpoch, subscribeAuthSessionChanged } from '@/lib/authSessionEvents';
import { getViewerWorkspace, saveViewerWorkspace, createViewerSnapshot, getViewerSnapshot, type ViewerWorkspace, type ViewerWorkspaceSelection } from '@/lib/api/workbenchState';
import type { ViewerWorkspaceCapture, ViewerWorkspaceController } from './ViewerWorkspaceContext';
import { publishWorkspaceExperiment } from '@/lib/api/workspaceExperiment';
import { useViewerSnapshots } from './useViewerSnapshots';

interface Options {
  initialSessionId: string | null;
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
  const savingRef = useRef(false);
  const autoAttempted = useRef(false);
  const restoringKey = useRef<string | null>(null);
  const [state, setState] = useState<{ epoch: number; workspace: ViewerWorkspace | null }>({ epoch, workspace: null });
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pending, setPending] = useState<{ epoch: number; selection: ViewerWorkspaceSelection; key: string } | null>(null);
  const [restored, setRestored] = useState<ViewerWorkspaceController['restored']>(null);
  const workspace = state.epoch === epoch ? state.workspace : null;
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
  const snapshots = useViewerSnapshots({ selection: buildSelection, restore: (selection, key) => {
    autoAttempted.current = true;
    active.current?.abort(); setLoading(false); savingRef.current = false; setSaving(false);
    queueRestoration(selection, key); latest.current.navigate(selection.sessionId);
  } });
  const load = useCallback(async () => {
    restoringKey.current = null;
    active.current?.abort();
    const controller = new AbortController(); active.current = controller;
    setLoading(true); setMessage(null);
    try {
      const response = await getViewerWorkspace(controller.signal);
      if (controller.signal.aborted || getAuthSessionEpoch() !== epoch) return;
      setState({ epoch, workspace: response }); setMessage(response.message);
      if (!autoAttempted.current) {
        autoAttempted.current = true;
        if (latest.current.initialSnapshotId) {
          const snapshot = await getViewerSnapshot(latest.current.initialSnapshotId, controller.signal);
          if (controller.signal.aborted || getAuthSessionEpoch() !== epoch) return;
          if (snapshot.status !== 'current' || !snapshot.selection) throw new Error(snapshot.message ?? '저장한 작업의 원본을 확인해 주세요.');
          queueRestoration(snapshot.selection, `${epoch}:link:${snapshot.snapshotId}`);
          latest.current.navigate(snapshot.selection.sessionId);
        } else if (response.status === 'current' && response.selection?.sessionId === latest.current.initialSessionId) {
          queueRestoration(response.selection, `${epoch}:${response.revision}:auto`);
        }
      }
    } catch (error) {
      if (!controller.signal.aborted && getAuthSessionEpoch() === epoch) setMessage(error instanceof Error ? error.message : '저장 상태를 다시 확인해 주세요.');
    } finally { if (!controller.signal.aborted && getAuthSessionEpoch() === epoch) setLoading(false); }
  }, [epoch, queueRestoration]);
  useEffect(() => {
    autoAttempted.current = false; restoringKey.current = null; setRestored(null); setPending(null); setSaving(false); savingRef.current = false;
    void load(); return () => { restoringKey.current = null; active.current?.abort(); };
  }, [load]);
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
  const restore = useCallback(async () => {
    restoringKey.current = null;
    // Every explicit reopen verifies current rights/source again, rather than using a stale GET response.
    active.current?.abort();
    const controller = new AbortController(); active.current = controller;
    setLoading(true); setMessage(null);
    try {
      const response = await getViewerWorkspace(controller.signal);
      if (controller.signal.aborted || getAuthSessionEpoch() !== epoch) return;
      setState({ epoch, workspace: response }); setMessage(response.message);
      if (response.status === 'current' && response.selection) {
        queueRestoration(response.selection, `${epoch}:${response.revision}:${Date.now()}`);
        latest.current.navigate(response.selection.sessionId);
      } else if (response.status === 'empty') setMessage('결과 화면에서 작업 저장을 누르면 이어서 열 수 있습니다.');
    } catch (error) { if (!controller.signal.aborted) setMessage(error instanceof Error ? error.message : '저장 상태를 다시 확인해 주세요.'); }
    finally { if (!controller.signal.aborted) setLoading(false); }
  }, [epoch, queueRestoration]);
  const save: ViewerWorkspaceController['save'] = useCallback(async (jobId, frame, tools, indexRegion, camera) => {
    const selection = buildSelection({ jobId, frame, tools, indexRegion, camera });
    if (savingRef.current) return;
    if (!workspace || !selection) { setMessage('세션과 원본 결과가 준비되면 다시 저장해 주세요.'); return; }
    savingRef.current = true; setSaving(true); setMessage(null);
    const controller = new AbortController(); active.current?.abort(); active.current = controller;
    let savedLocally = false;
    try {
      const response = await saveViewerWorkspace(workspace.revision, selection, controller.signal);
      if (controller.signal.aborted || getAuthSessionEpoch() !== epoch) return;
      setState({ epoch, workspace: response });
      savedLocally = true;
      setMessage('개인 작업 저장 완료. 실험 게시판에 기록하는 중입니다.');
      const name = `${frame.fieldName} · 출력 ${frame.outputTimestep} · ${new Date().toLocaleString()}`.slice(0, 100);
      const snapshot = await createViewerSnapshot(name, selection, controller.signal);
      if (controller.signal.aborted || getAuthSessionEpoch() !== epoch) return;
      try {
        await publishWorkspaceExperiment(snapshot, selection, window.location.origin, controller.signal);
        if (!controller.signal.aborted && getAuthSessionEpoch() === epoch) setMessage('작업을 저장하고 실험 게시판에 등록했습니다. 저장한 작업 열기에서 다시 열 수 있습니다.');
      } catch (cause) {
        if (!controller.signal.aborted && getAuthSessionEpoch() === epoch) setMessage(`개인 작업은 저장됐지만 게시판 등록을 확인하지 못했습니다. 저장한 작업 열기에서 복원할 수 있습니다. ${cause instanceof Error ? cause.message : ''}`);
      }
    } catch (error) { if (!controller.signal.aborted && getAuthSessionEpoch() === epoch) setMessage(`${savedLocally ? '마지막 작업은 저장됐지만 목록·게시판 등록을 확인하지 못했습니다. 이전 마지막 저장 열기로 복원할 수 있습니다. ' : ''}${error instanceof Error ? error.message : '작업 저장 상태를 다시 확인해 주세요.'}`); }
    finally { if (!controller.signal.aborted) { savingRef.current = false; setSaving(false); } }
  }, [workspace, epoch, buildSelection]);
  const dismissRestoration = useCallback(() => {
    autoAttempted.current = true;
    restoringKey.current = null;
    active.current?.abort(); setLoading(false); setPending(null); setRestored(null);
  }, []);
  return { workspace, loading, load, restore, dismissRestoration, controller: { ready: !!workspace && !loading && options.ready && !!options.sessionId && !!options.simulationId, saving, message,
    loading, workspaceStatus: workspace?.status ?? null, restore,
    restored: state.epoch === epoch ? restored : null, save, snapshots } satisfies ViewerWorkspaceController };
}
