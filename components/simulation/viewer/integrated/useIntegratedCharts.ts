'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '@/lib/apiClient';
import { subscribeAuthSessionChanged } from '@/lib/authSessionEvents';
import { downloadIntegratedData, type IntegratedDataDownload, type IntegratedDataTimestepPage } from '@/lib/api/integratedData';
import { loadIntegratedCatalog } from '../downloads/integratedDataSource';
import { selectDownloadTimesteps, type DownloadRange } from '../downloads/downloadTypes';
import { describeDownloadError } from '../downloads/useSidebarDownload';
import { IntegratedChartSession, type IntegratedChartProcessor } from './IntegratedChartSession';
import { IntegratedChartCache, type CachedIntegratedRange } from './IntegratedChartCache';
import { INTEGRATED_CHART_MAX_BYTES, INTEGRATED_CHART_MAX_SERIES, type IntegratedChartView, type IntegratedTableInfo, type IntegratedXAxis } from './IntegratedChartTypes';

interface IntegratedChartServices {
  loadCatalog: (jobId: string, signal: AbortSignal) => Promise<IntegratedDataTimestepPage>;
  download: (jobId: string, catalog: IntegratedDataTimestepPage, range: DownloadRange, signal: AbortSignal, progress: (bytes: number) => void, maxBytes: number) => Promise<IntegratedDataDownload>;
  createProcessor: () => IntegratedChartProcessor;
}
const defaultServices: IntegratedChartServices = {
  loadCatalog: loadIntegratedCatalog,
  download: (jobId, catalog, range, signal, progress, maxBytes) => downloadIntegratedData(jobId, {
    snapshotId: catalog.snapshotId, fromTimestep: range.from, toTimestep: range.to,
  }, signal, progress, maxBytes),
  createProcessor: () => new IntegratedChartSession(),
};
type IntegratedChartStatus = 'idle' | 'loadingCatalog' | 'ready' | 'loadingData' | 'plotting' | 'shown' | 'error' | 'cancelled';

export interface IntegratedChartsController {
  open: boolean;
  catalog: IntegratedDataTimestepPage | null;
  from: number | null;
  to: number | null;
  table: IntegratedTableInfo | null;
  xColumn: IntegratedXAxis | null;
  yColumns: number[];
  charts: IntegratedChartView[];
  status: IntegratedChartStatus;
  busy: boolean;
  canLoad: boolean;
  message: string;
  error: string;
  show: () => void;
  close: () => void;
  cancel: () => void;
  refresh: () => void;
  setFrom: (value: number) => void;
  setTo: (value: number) => void;
  setXColumn: (value: IntegratedXAxis) => void;
  toggleYColumn: (value: number) => void;
  loadData: () => Promise<void>;
}

/** Keep the selected CSV snapshot separate from live VTK; stale range/job/session work cannot publish charts. */
export function useIntegratedCharts(jobId: string, ownerKey = jobId, services = defaultServices): IntegratedChartsController {
  const [open, setOpen] = useState(false);
  const [catalog, setCatalog] = useState<IntegratedDataTimestepPage | null>(null);
  const [from, setFrom] = useState<number | null>(null), [to, setTo] = useState<number | null>(null);
  const [table, setTable] = useState<IntegratedTableInfo | null>(null);
  const [xColumn, setXColumn] = useState<IntegratedXAxis | null>(null), [yColumns, setYColumns] = useState<number[]>([]);
  const [charts, setCharts] = useState<IntegratedChartView[]>([]);
  const [status, setStatus] = useState<IntegratedChartStatus>('idle');
  const [message, setMessage] = useState(''), [error, setError] = useState('');
  const active = useRef<AbortController | null>(null);
  const processor = useRef<IntegratedChartProcessor | null>(null);
  const [cache] = useState(() => new IntegratedChartCache());
  const currentEntry = useRef<CachedIntegratedRange | null>(null);
  const renderGeneration = useRef(0);
  const axes = useRef<{ x: string | null; timestep: boolean; y: string[] | null }>({ x: null, timestep: true, y: null });

  const stopWork = useCallback(() => {
    active.current?.abort(); active.current = null;
    if (processor.current && !cache.owns(processor.current)) processor.current.dispose();
    processor.current = null; currentEntry.current = null; renderGeneration.current++;
  }, [cache]);
  const clearData = useCallback(() => {
    stopWork();
    setTable(null); setCharts([]); setXColumn(null); setYColumns([]);
  }, [stopWork]);

  useEffect(() => {
    const reset = () => {
      clearData(); cache.clear(); setOpen(false); setCatalog(null); setFrom(null); setTo(null);
      axes.current = { x: null, timestep: true, y: null }; setStatus('idle'); setMessage(''); setError('');
    };
    reset();
    const unsubscribe = subscribeAuthSessionChanged(reset);
    return () => { stopWork(); cache.clear(); unsubscribe(); };
  }, [jobId, ownerKey, clearData, stopWork, cache]);

  const refreshCatalog = async (reconfirm = false): Promise<void> => {
    clearData(); cache.clear(); setCatalog(null); setStatus('loadingCatalog'); setMessage('timestep 목록을 불러오는 중…'); setError('');
    const controller = new AbortController(); active.current = controller;
    try {
      const next = await services.loadCatalog(jobId, controller.signal);
      if (controller.signal.aborted || active.current !== controller) return;
      setCatalog(next);
      const retains = from !== null && to !== null && next.timesteps.includes(from) && next.timesteps.includes(to);
      setFrom(retains ? from : next.timesteps[0] ?? null); setTo(retains ? to : next.timesteps.at(-1) ?? null);
      setStatus('ready');
      setMessage(reconfirm ? '목록이 갱신되었습니다. 범위를 확인한 뒤 데이터를 다시 불러와 주세요.' : '');
    } catch (failure) {
      if (!controller.signal.aborted && active.current === controller) { setStatus('error'); setMessage(''); setError(describeDownloadError(failure)); }
    } finally { if (active.current === controller) active.current = null; }
  };

  const plot = async (entry: CachedIntegratedRange, x: IntegratedXAxis, y: number[], restored = false): Promise<void> => {
    const session = entry.processor;
    const generation = ++renderGeneration.current;
    const readyMessage = !y.length ? 'Y축 열을 선택해 주세요.' : restored ? '캐시에서 복원했습니다. 최신 데이터는 목록 새로고침으로 불러오세요.' : '';
    if (entry.view?.x === x && entry.view.y.length === y.length && entry.view.y.every((column, index) => column === y[index])) {
      setCharts(entry.view.charts); setStatus('shown'); setMessage(readyMessage); setError('');
      return;
    }
    setCharts([]); setError(''); setMessage(y.length ? '그래프를 그리는 중…' : 'Y축 열을 선택해 주세요.');
    setStatus(y.length ? 'plotting' : 'shown');
    if (!y.length) { entry.view = { x, y, charts: [] }; return; }
    try {
      const next = await session.plot(x, y);
      if (generation !== renderGeneration.current || processor.current !== session) return;
      entry.view = { x, y, charts: next };
      setCharts(next); setStatus('shown'); setMessage(readyMessage);
    } catch (failure) {
      if (generation !== renderGeneration.current || processor.current !== session) return;
      cache.remove(session); processor.current = null; currentEntry.current = null;
      setStatus('error'); setMessage(''); setError(describeDownloadError(failure));
    }
  };

  /** Restore header/axes on the main thread; numeric arrays stay in their existing Worker. */
  const displayEntry = async (entry: CachedIntegratedRange, restored: boolean): Promise<void> => {
    processor.current = entry.processor; currentEntry.current = entry;
    const info = entry.table;
    const numeric = info.columns.filter(column => column.numericCount > 0);
    const retainedX = !axes.current.timestep ? numeric.find(column => column.name === axes.current.x) : undefined;
    const x: IntegratedXAxis = retainedX?.index ?? 'timestep';
    const retained = numeric.filter(column => axes.current.y?.includes(column.name));
    const y = (axes.current.y?.length === 0 ? [] : retained.length ? retained : numeric.filter(column => column.index !== x).slice(0, 1)).map(column => column.index);
    setTable(info); setXColumn(x); setYColumns(y);
    axes.current = { x: retainedX?.name ?? null, timestep: x === 'timestep', y: y.map(index => info.columns[index].name) };
    await plot(entry, x, y, restored);
  };

  const busy = status === 'loadingCatalog' || status === 'loadingData' || status === 'plotting';
  const canLoad = !busy && !!catalog && from !== null && to !== null && from <= to;
  const loadData = async (): Promise<void> => {
    if (!canLoad || active.current || !catalog || from === null || to === null) return;
    const cached = cache.get(catalog.snapshotId, { from, to });
    if (cached) { clearData(); await displayEntry(cached, true); return; }
    clearData(); setError(''); setMessage('선택한 CSV 범위를 불러오는 중…'); setStatus('loadingData');
    const controller = new AbortController(); active.current = controller;
    try {
      const steps = selectDownloadTimesteps(catalog.timesteps, { from, to });
      let session: IntegratedChartProcessor | null = null;
      let info: IntegratedTableInfo | null = null;
      let byteSize = 0;
      // Single-step responses provide a reliable row→timestep mapping without a CSV timestep column.
      for (const [index, timestep] of steps.entries()) {
        controller.signal.throwIfAborted();
        if (Date.parse(catalog.snapshotExpiresAt) <= Date.now()) throw new ApiError(409, { error: { code: 'INTEGRATED_DATA_SNAPSHOT_EXPIRED', message: '목록이 만료되었습니다.' } });
        const remaining = INTEGRATED_CHART_MAX_BYTES - byteSize;
        if (remaining <= 0) throw new Error('그래프 데이터 한도를 초과했습니다. 더 작은 timestep 범위를 선택해 주세요.');
        const prefix = `${index + 1} / ${steps.length} timestep · ${timestep}`;
        setMessage(`${prefix} 읽는 중…`);
        const file = await services.download(jobId, catalog, { from: timestep, to: timestep }, controller.signal, bytes => {
          if (!controller.signal.aborted && active.current === controller) setMessage(`${prefix} · ${((byteSize + bytes) / 1024 / 1024).toFixed(1)} MiB 수신 중…`);
        }, remaining);
        if (controller.signal.aborted || active.current !== controller) return;
        byteSize += file.blob.size;
        if (byteSize > INTEGRATED_CHART_MAX_BYTES) throw new Error('그래프 데이터 한도를 초과했습니다. 더 작은 timestep 범위를 선택해 주세요.');
        session ??= services.createProcessor(); processor.current = session;
        setMessage(`${prefix} · CSV 열과 수치를 읽는 중…`);
        info = await session.append(file.blob, file.contentType, timestep, controller.signal);
        if (controller.signal.aborted || active.current !== controller) return;
      }
      if (!info || !session) throw new Error('선택한 timestep의 데이터가 없습니다.');
      const entry: CachedIntegratedRange = { processor: session, table: info, byteSize, view: null };
      cache.store(catalog.snapshotId, { from, to }, entry);
      await displayEntry(entry, false);
    } catch (failure) {
      if (controller.signal.aborted || active.current !== controller) return;
      if (failure instanceof ApiError && failure.status === 409 && ['INTEGRATED_DATA_SNAPSHOT_EXPIRED', 'INTEGRATED_DATA_SNAPSHOT_CHANGED'].includes(failure.code)) {
        await refreshCatalog(true);
      } else {
        processor.current?.dispose(); processor.current = null;
        setStatus('error'); setMessage(''); setError(describeDownloadError(failure));
      }
    } finally { if (active.current === controller) active.current = null; }
  };

  const changeBoundary = (boundary: 'from' | 'to', value: number): void => {
    if (!catalog?.timesteps.includes(value)) return;
    clearData(); if (boundary === 'from') setFrom(value); else setTo(value);
    setStatus('ready'); setError(''); setMessage('범위가 변경되었습니다. 데이터를 불러와 주세요.');
  };
  return { open, catalog, from, to, table, xColumn, yColumns, charts, status, busy, canLoad, message, error, loadData,
    show: () => {
      if (open) return;
      setOpen(true);
      const cached = catalog && from !== null && to !== null ? cache.get(catalog.snapshotId, { from, to }) : undefined;
      if (cached) { void displayEntry(cached, true); return; }
      if (catalog && Date.parse(catalog.snapshotExpiresAt) > Date.now()) { setStatus('ready'); setMessage('범위를 확인한 뒤 데이터를 불러와 주세요.'); setError(''); return; }
      void refreshCatalog();
    },
    close: () => { clearData(); setOpen(false); setStatus('idle'); setMessage(''); setError(''); },
    cancel: () => { clearData(); setStatus('cancelled'); setMessage('그래프 작업을 취소했습니다.'); setError(''); },
    refresh: () => { void refreshCatalog(); }, setFrom: value => changeBoundary('from', value), setTo: value => changeBoundary('to', value),
    setXColumn: value => {
      if (!table || (value !== 'timestep' && !table.columns[value]?.numericCount) || !currentEntry.current) return;
      axes.current.x = value === 'timestep' ? null : table.columns[value].name;
      axes.current.timestep = value === 'timestep'; setXColumn(value); void plot(currentEntry.current, value, yColumns);
    },
    toggleYColumn: value => {
      if (!table?.columns[value]?.numericCount || !currentEntry.current || xColumn === null) return;
      const selected = new Set(axes.current.y);
      const name = table.columns[value].name;
      if (selected.has(name)) selected.delete(name); else if (selected.size < INTEGRATED_CHART_MAX_SERIES) selected.add(name); else return;
      const next = table.columns.filter(column => selected.has(column.name)).map(column => column.index);
      axes.current.y = [...selected]; setYColumns(next); void plot(currentEntry.current, xColumn, next);
    },
  };
}
