'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { getAuthSessionEpoch, subscribeAuthSessionChanged } from '@/lib/authSessionEvents';
import { getExperiment, getExperimentScreenshot, listExperiments, prepareExperimentDownload, retryExperiment,
  type ExperimentPage, type SavedExperiment } from '@/lib/api/experiments';

/** 게시판 조회·진행률 갱신·이미지 수명은 인증 세션 단위로 관리한다. */
export function useExperimentBoard(initialSaveId?: string | null) {
  const epoch = useSyncExternalStore(subscribeAuthSessionChanged, getAuthSessionEpoch, getAuthSessionEpoch);
  const [page, setPage] = useState(1);
  const [selectedId, select] = useState<string | null>(initialSaveId ?? null);
  const [state, setState] = useState<{ epoch: number; list: ExperimentPage | null; detail: SavedExperiment | null }>({ epoch, list: null, detail: null });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [image, setImage] = useState<{ epoch: number; id: string; url: string } | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [ticket, setTicket] = useState<{ epoch: number; id: string; action: string; token: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const active = useRef<AbortController | null>(null);
  const mutation = useRef<AbortController | null>(null);
  const stateNow = state.epoch === epoch ? state : { list: null, detail: null };
  const detail = stateNow.detail?.saveId === selectedId ? stateNow.detail : null;
  const screenshotId = detail?.status === 'completed' ? detail.saveId : null;
  const reload = useCallback(async () => {
    active.current?.abort();
    const controller = new AbortController(); active.current = controller;
    setError(null);
    try {
      const [list, detail] = await Promise.all([listExperiments(page, controller.signal), selectedId ? getExperiment(selectedId, controller.signal) : Promise.resolve(null)]);
      if (!controller.signal.aborted && getAuthSessionEpoch() === epoch) setState({ epoch, list, detail });
    } catch (cause) {
      if (!controller.signal.aborted && getAuthSessionEpoch() === epoch) setError(cause instanceof Error ? cause.message : '실험 게시판을 불러오지 못했습니다.');
    } finally { if (!controller.signal.aborted && getAuthSessionEpoch() === epoch) setLoading(false); }
  }, [epoch, page, selectedId]);
  // 모달은 전달받은 실험을 선택하고 직접 주소로 연 페이지에서만 URL을 읽는다.
  useEffect(() => {
    if (initialSaveId !== undefined) { select(initialSaveId); return; }
    const id = new URLSearchParams(window.location.search).get('save');
    if (id) select(id);
  }, [initialSaveId]);
  useEffect(() => {
    setLoading(true); void reload();
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void reload(); }, 10000);
    return () => { window.clearInterval(timer); active.current?.abort(); };
  }, [reload]);
  useEffect(() => { setTicket(null); setBusy(false); mutation.current?.abort(); return () => mutation.current?.abort(); }, [epoch, selectedId]);
  useEffect(() => {
    setImage(null); setImageError(null);
    if (!screenshotId) return;
    const controller = new AbortController();
    let url: string | null = null;
    void getExperimentScreenshot(screenshotId, controller.signal).then(blob => {
      if (controller.signal.aborted || getAuthSessionEpoch() !== epoch) return;
      url = URL.createObjectURL(blob); setImage({ epoch, id: screenshotId, url });
    }).catch(cause => { if (!controller.signal.aborted && getAuthSessionEpoch() === epoch) setImageError(cause instanceof Error ? cause.message : '화면을 불러오지 못했습니다.'); });
    return () => { controller.abort(); if (url) URL.revokeObjectURL(url); };
  }, [screenshotId, epoch]);
  useEffect(() => { if (!ticket) return; const timer = window.setTimeout(() => setTicket(null), 110000); return () => window.clearTimeout(timer); }, [ticket]);
  const action = async (kind: 'retry' | 'download') => {
    if (!detail || busy) return;
    setBusy(true); setError(null);
    const controller = new AbortController(); mutation.current = controller;
    try {
      if (kind === 'retry') { await retryExperiment(detail.saveId, controller.signal); if (!controller.signal.aborted && getAuthSessionEpoch() === epoch) await reload(); }
      else {
        const download = await prepareExperimentDownload(detail.saveId, controller.signal);
        if (!controller.signal.aborted && getAuthSessionEpoch() === epoch) setTicket({ epoch, id: detail.saveId, ...download });
      }
    } catch (cause) { if (!controller.signal.aborted && getAuthSessionEpoch() === epoch) setError(cause instanceof Error ? cause.message : '요청을 완료하지 못했습니다.'); }
    finally { if (!controller.signal.aborted && getAuthSessionEpoch() === epoch) setBusy(false); }
  };
  return { list: stateNow.list, detail, page, setPage, selectedId, select, loading, error, busy, reload, action,
    screenshot: image?.epoch === epoch && image.id === selectedId ? image.url : null, imageError,
    ticket: ticket?.epoch === epoch && ticket.id === selectedId ? ticket : null };
}
