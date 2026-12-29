'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useViewerWorkspaceContext } from '../workbench/state/ViewerWorkspaceContext';
import { thicknessDownloadName } from './thicknessDownloads';
import { supportsDirectFileSave } from '@/lib/downloads/browserFile';
import {
  getInterfaceThicknessArtifact, saveInterfaceThicknessArtifact, getInterfaceThicknessState, requestInterfaceThickness,
  InterfaceThicknessUnavailableError,
  type InterfaceThicknessArtifact, type InterfaceThicknessState,
} from '@/lib/api/interfaceThickness';

/** 버튼으로 연 보고서는 미접수일 때만 시작한다. 조회·polling은 새 분석을 만들지 않는다. */
export function useInterfaceThickness(resultId: string, startIfMissing = false, selectedTitle?: string) {
  const workspace = useViewerWorkspaceContext();
  const sessionTitle = selectedTitle ?? workspace?.sessionTitle;
  const [state, setState] = useState<InterfaceThicknessState | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [isLoading, setLoading] = useState(true);
  const [isSubmitting, setSubmitting] = useState(false);
  const [downloading, setDownloading] = useState<InterfaceThicknessArtifact | null>(null);
  const [graphUrl, setGraphUrl] = useState<string | null>(null);
  const lifetime = useRef<AbortController | null>(null);
  const requestSequence = useRef(0);
  const [pollRevision, setPollRevision] = useState(0);

  const refresh = useCallback(async (signal?: AbortSignal, requestIfMissing = false) => {
    const sequence = ++requestSequence.current;
    setError(null);
    try {
      let next = await getInterfaceThicknessState(resultId, signal);
      if (signal?.aborted || sequence !== requestSequence.current) return;
      if (next === null && requestIfMissing) {
        setSubmitting(true);
        next = await requestInterfaceThickness(resultId, signal);
        if (!signal?.aborted && sequence === requestSequence.current) {
          window.dispatchEvent(new Event('pfm-quality-updated'));
        }
      }
      if (!signal?.aborted && sequence === requestSequence.current) setState(next);
    } catch (reason) {
      if (signal?.aborted || sequence !== requestSequence.current) return;
      setError(reason);
    } finally {
      if (!signal?.aborted && sequence === requestSequence.current) {
        setLoading(false);
        setSubmitting(false);
        setPollRevision(value => value + 1);
      }
    }
  }, [resultId]);

  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    setState(null);
    setError(null);
    setLoading(true);
    setSubmitting(false);
    void refresh(controller.signal, startIfMissing);
    return () => controller.abort();
  }, [refresh, startIfMissing]);

  useEffect(() => {
    if (!state || !['queued', 'running'].includes(state.status) || error || isLoading || isSubmitting) return;
    const controller = new AbortController();
    const timer = setTimeout(() => void refresh(controller.signal), 5000);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [state, error, isLoading, isSubmitting, refresh, pollRevision]);

  useEffect(() => {
    setGraphUrl(null);
    if (state?.status !== 'completed') return;
    const controller = new AbortController();
    let url: string | null = null;
    void getInterfaceThicknessArtifact(resultId, 'thickness_vs_frame.png', controller.signal).then(blob => {
      if (controller.signal.aborted) return;
      url = URL.createObjectURL(blob);
      setGraphUrl(url);
    }).catch(reason => { if (!controller.signal.aborted) setError(reason); });
    return () => { controller.abort(); if (url) URL.revokeObjectURL(url); };
  }, [resultId, state?.status, state?.updatedAt]);

  const start = useCallback(async () => {
    const sequence = ++requestSequence.current;
    const signal = lifetime.current?.signal;
    setSubmitting(true);
    setError(null);
    try {
      const next = await requestInterfaceThickness(resultId, signal);
      if (!signal?.aborted && sequence === requestSequence.current) {
        setState(next);
        window.dispatchEvent(new Event('pfm-quality-updated'));
      }
    } catch (reason) {
      if (!signal?.aborted && sequence === requestSequence.current) setError(reason);
    } finally {
      if (!signal?.aborted) setSubmitting(false);
    }
  }, [resultId]);

  const download = useCallback(async (filename: InterfaceThicknessArtifact) => {
    const signal = lifetime.current?.signal;
    const suggestedName = thicknessDownloadName(filename, sessionTitle);
    setDownloading(filename);
    setError(null);
    try {
      if (signal && supportsDirectFileSave()) {
        await saveInterfaceThicknessArtifact(resultId, filename, signal, suggestedName);
        return;
      }
      const blob = await getInterfaceThicknessArtifact(resultId, filename, signal);
      if (signal?.aborted) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = suggestedName;
      link.click();
      // 브라우저가 다운로드를 시작한 다음 메모리를 회수한다.
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (reason) {
      if (!signal?.aborted && !(reason instanceof DOMException && reason.name === 'AbortError')) setError(reason);
    } finally {
      if (!signal?.aborted) setDownloading(null);
    }
  }, [resultId, sessionTitle]);

  return { state, error, isLoading, isSubmitting, downloading, graphUrl, start, download,
    unavailableMessage: error instanceof InterfaceThicknessUnavailableError ? error.message : null,
    refresh: () => {
      setLoading(true);
      return refresh(lifetime.current?.signal);
    } };
}
