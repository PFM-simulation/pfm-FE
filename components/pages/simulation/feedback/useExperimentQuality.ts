'use client';

import { useEffect, useRef, useState } from 'react';
import { thicknessDownloadName } from '@/components/simulation/interface-thickness/thicknessDownloads';
import { getExperimentQuality, getExperimentQualityGraph, supportsExperimentQuality, type ExperimentQualityPage, type ExperimentQualityReport } from '@/lib/api/experimentQuality';

/** 게시된 보고서만 읽는다. 화면을 열거나 새로고침해도 평가 POST는 보내지 않는다. */
export function useExperimentQuality(formId: string, rowId: string, page: number, sessionTitle?: string) {
  const [data, setData] = useState<ExperimentQualityPage | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [supported, setSupported] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const lifetime = useRef<AbortController | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    let timer: ReturnType<typeof setTimeout> | undefined;
    setLoading(true);
    setData(null);
    setError(null);
    setSupported(null);
    const poll = async () => {
      try {
        const result = await getExperimentQuality(formId, rowId, page, controller.signal);
        if (controller.signal.aborted) return;
        setData(result);
        setError(null);
        timer = setTimeout(() => void poll(), result.items.some(item => ['waiting', 'evaluating'].includes(item.status)) ? 10000 : 30000);
      } catch (reason) {
        if (!controller.signal.aborted) setError(reason);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    void supportsExperimentQuality(controller.signal).then(available => {
      if (controller.signal.aborted) return;
      setSupported(available);
      if (available) void poll();
      else setLoading(false);
    }).catch(reason => {
      if (!controller.signal.aborted) { setError(reason); setLoading(false); }
    });
    return () => { controller.abort(); clearTimeout(timer); };
  }, [formId, rowId, page, revision]);

  const download = async (item: ExperimentQualityReport, graph: boolean) => {
    const signal = lifetime.current?.signal;
    if (!signal || signal.aborted) return;
    setDownloading(item.jobId);
    setError(null);
    try {
      const blob = graph ? await getExperimentQualityGraph(formId, rowId, item.jobId, item.analysis!.createdAt, signal)
        : new Blob([JSON.stringify({jobId: item.jobId, title: item.title, analysis: item.analysis}, null, 2)], {type: 'application/json'});
      if (signal.aborted) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = thicknessDownloadName(graph ? 'thickness_vs_frame.png' : 'summary.json', sessionTitle || item.title);
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (reason) {
      if (!signal.aborted) setError(reason);
    } finally {
      if (!signal.aborted) setDownloading(null);
    }
  };
  return {data, error, supported, loading, downloading, download, refresh: () => setRevision(value => value + 1)};
}
