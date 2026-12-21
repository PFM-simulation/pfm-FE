'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { supportsDirectFileSave } from '@/lib/downloads/browserFile';
import {
  getInterfaceThicknessArtifact, saveInterfaceThicknessArtifact, getInterfaceThicknessState, requestInterfaceThickness,
  InterfaceThicknessUnavailableError,
  type InterfaceThicknessArtifact, type InterfaceThicknessState,
} from '@/lib/api/interfaceThickness';

/** 결과 선택 변경 시 요청·timer·Blob URL을 정리하는 분석 수명주기. */
export function useInterfaceThickness(resultId: string) {
  const [state, setState] = useState<InterfaceThicknessState | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [isLoading, setLoading] = useState(true);
  const [isSubmitting, setSubmitting] = useState(false);
  const [downloading, setDownloading] = useState<InterfaceThicknessArtifact | null>(null);
  const [graphUrl, setGraphUrl] = useState<string | null>(null);
  const lifetime = useRef<AbortController | null>(null);
  const requestSequence = useRef(0);
  const [pollRevision, setPollRevision] = useState(0);

  const refresh = useCallback(async (signal?: AbortSignal) => {
    const sequence = ++requestSequence.current;
    setError(null);
    try {
      const next = await getInterfaceThicknessState(resultId, signal);
      if (!signal?.aborted && sequence === requestSequence.current) setState(next);
    } catch (reason) {
      if (signal?.aborted || sequence !== requestSequence.current) return;
      setError(reason);
    } finally {
      if (!signal?.aborted && sequence === requestSequence.current) { setLoading(false); setPollRevision(value => value + 1); }
    }
  }, [resultId]);

  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    setState(null);
    setError(null);
    setLoading(true);
    void refresh(controller.signal);
    return () => controller.abort();
  }, [refresh]);

  useEffect(() => {
    if ((state && !['queued', 'running'].includes(state.status)) || error || isLoading) return;
    const controller = new AbortController();
    const timer = setTimeout(() => void refresh(controller.signal), 2000);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [state, error, isLoading, refresh, pollRevision]);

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
    setDownloading(filename);
    setError(null);
    try {
      if (signal && supportsDirectFileSave()) {
        await saveInterfaceThicknessArtifact(resultId, filename, signal);
        return;
      }
      const blob = await getInterfaceThicknessArtifact(resultId, filename, signal);
      if (signal?.aborted) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.click();
      // 브라우저가 다운로드를 시작한 다음 메모리를 회수한다.
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (reason) {
      if (!signal?.aborted && !(reason instanceof DOMException && reason.name === 'AbortError')) setError(reason);
    } finally {
      if (!signal?.aborted) setDownloading(null);
    }
  }, [resultId]);

  return { state, error, isLoading, isSubmitting, downloading, graphUrl, start, download,
    unavailableMessage: error instanceof InterfaceThicknessUnavailableError ? error.message : null,
    refresh: () => {
      setLoading(true);
      return refresh(lifetime.current?.signal);
    } };
}
