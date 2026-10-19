'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { getAuthSessionEpoch, subscribeAuthSessionChanged } from '@/lib/authSessionEvents';
import { getViewerWorkspace, saveViewerWorkspace, type ViewerWorkspace, type ViewerWorkspaceSelection } from '@/lib/api/workbenchState';
import type { ViewerWorkspaceController } from './ViewerWorkspaceContext';

interface Options {
  initialSessionId: string | null;
  sessionId: string | null;
  simulationId: string | null;
  ready: boolean;
  navigate: (sessionId: string) => void;
  open: (selection: ViewerWorkspaceSelection) => Promise<void>;
}

/** Owns server persistence and cancels replies at the authentication boundary. No credentials or private state in browser storage. */
export function useViewerWorkspace(options: Options) {
  const epoch = useSyncExternalStore(subscribeAuthSessionChanged, getAuthSessionEpoch, getAuthSessionEpoch);
  const latest = useRef(options); latest.current = options;
  const active = useRef<AbortController | null>(null);
  const savingRef = useRef(false);
  const autoAttempted = useRef(false);
  const [state, setState] = useState<{ epoch: number; workspace: ViewerWorkspace | null }>({ epoch, workspace: null });
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pending, setPending] = useState<{ epoch: number; selection: ViewerWorkspaceSelection; key: string } | null>(null);
  const [restored, setRestored] = useState<ViewerWorkspaceController['restored']>(null);
  const workspace = state.epoch === epoch ? state.workspace : null;
  const load = useCallback(async () => {
    active.current?.abort();
    const controller = new AbortController(); active.current = controller;
    setLoading(true); setMessage(null);
    try {
      const response = await getViewerWorkspace(controller.signal);
      if (controller.signal.aborted || getAuthSessionEpoch() !== epoch) return;
      setState({ epoch, workspace: response }); setMessage(response.message);
      if (!autoAttempted.current) {
        autoAttempted.current = true;
        if (response.status === 'current' && response.selection?.sessionId === latest.current.initialSessionId) {
          setPending({ epoch, selection: response.selection, key: `${epoch}:${response.revision}:auto` });
        }
      }
    } catch (error) {
      if (!controller.signal.aborted && getAuthSessionEpoch() === epoch) setMessage(error instanceof Error ? error.message : '저장 상태를 다시 확인해 주세요.');
    } finally { if (!controller.signal.aborted && getAuthSessionEpoch() === epoch) setLoading(false); }
  }, [epoch]);
  useEffect(() => {
    autoAttempted.current = false; setRestored(null); setPending(null); setSaving(false); savingRef.current = false;
    void load(); return () => active.current?.abort();
  }, [load]);
  useEffect(() => {
    if (!pending || pending.epoch !== epoch || !options.ready
      || pending.selection.sessionId !== options.sessionId || pending.selection.simulationId !== options.simulationId) return;
    setPending(null);
    setRestored({ key: pending.key, selection: pending.selection });
    void latest.current.open(pending.selection).then(() => {
      if (getAuthSessionEpoch() === epoch) setMessage('저장한 결과를 선택했습니다. 원본 확인 후 분석 설정을 복원합니다.');
    }).catch(error => {
      if (getAuthSessionEpoch() === epoch) { setRestored(null); setMessage(error instanceof Error ? error.message : '저장한 결과를 다시 열어 주세요.'); }
    });
  }, [pending, epoch, options.ready, options.sessionId, options.simulationId]);
  const restore = useCallback(async () => {
    // Every explicit reopen verifies current rights/source again, rather than using a stale GET response.
    active.current?.abort();
    const controller = new AbortController(); active.current = controller;
    setLoading(true);
    try {
      const response = await getViewerWorkspace(controller.signal);
      if (controller.signal.aborted || getAuthSessionEpoch() !== epoch) return;
      setState({ epoch, workspace: response }); setMessage(response.message);
      if (response.status === 'current' && response.selection) {
        setPending({ epoch, selection: response.selection, key: `${epoch}:${response.revision}:${Date.now()}` });
        latest.current.navigate(response.selection.sessionId);
      } else if (response.status === 'empty') setMessage('결과 화면에서 작업 저장을 누르면 이어서 열 수 있습니다.');
    } catch (error) { if (!controller.signal.aborted) setMessage(error instanceof Error ? error.message : '저장 상태를 다시 확인해 주세요.'); }
    finally { if (!controller.signal.aborted) setLoading(false); }
  }, [epoch]);
  const save: ViewerWorkspaceController['save'] = useCallback(async (jobId, frame, tools, indexRegion) => {
    const owner = latest.current;
    if (!workspace || !owner.sessionId || !owner.simulationId || savingRef.current) return;
    savingRef.current = true; setSaving(true); setMessage(null);
    const controller = new AbortController(); active.current?.abort(); active.current = controller;
    try {
      const response = await saveViewerWorkspace(workspace.revision, {
        sessionId: owner.sessionId, simulationId: owner.simulationId, jobId,
        frame: { resultId: frame.resultId, fieldName: frame.fieldName, outputTimestep: frame.outputTimestep,
          arrayAssociation: frame.arrayAssociation, component: frame.component,
          expectedContentVersion: frame.contentVersion, expectedPhysicalTime: frame.physicalTime },
        tools: tools.map(({ source, ...tool }) => ({ ...tool, sourceInstanceId: source.kind === 'analysis' ? source.instanceId : null })),
        indexRegion,
      }, controller.signal);
      if (controller.signal.aborted || getAuthSessionEpoch() !== epoch) return;
      setState({ epoch, workspace: response }); setMessage('결과 화면과 분석 설정을 계정에 저장했습니다.');
    } catch (error) { if (!controller.signal.aborted) setMessage(error instanceof Error ? error.message : '작업 저장을 다시 시도해 주세요.'); }
    finally { if (!controller.signal.aborted) { savingRef.current = false; setSaving(false); } }
  }, [workspace, epoch]);
  const dismissRestoration = useCallback(() => {
    autoAttempted.current = true;
    active.current?.abort(); setLoading(false); setPending(null); setRestored(null);
  }, []);
  return { workspace, loading, load, restore, dismissRestoration, controller: { ready: !!workspace && !loading, saving, message,
    restored: state.epoch === epoch ? restored : null, save } satisfies ViewerWorkspaceController };
}
