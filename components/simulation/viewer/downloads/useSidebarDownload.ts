'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '@/lib/apiClient';
import { subscribeAuthSessionChanged } from '@/lib/authSessionEvents';
import { CSV_INTERVAL_ENABLED, isDownloadInterval, selectDownloadTimesteps, saveDownload, type DownloadCatalog, type DownloadSource } from './downloadTypes';
import { openDownloadFile, supportsDirectFileSave } from '@/lib/downloads/browserFile';
import { downloadSelection, streamDownloadSelection, validateDownloadSelection, DownloadSelectionError } from './downloadSelection';

type DownloadStatus = 'idle' | 'loading' | 'ready' | 'downloading' | 'saved' | 'error' | 'cancelled';

export interface DownloadRangeGroup {
  key: string;
  catalog: DownloadCatalog;
  from: number | null;
  to: number | null;
  selectedCount: number;
  intervalInput: string;
  interval?: number;
  intervalError?: string;
  supportsCsvInterval?: boolean;
  otherCount?: number;
  singleTimestep?: boolean;
  mixedSingleTimestep?: boolean;
}

export interface SidebarDownloadController {
  open: boolean;
  sources: DownloadSource[];
  selectedIds: string[];
  selectionLabel: string;
  description: string;
  allSelected: boolean;
  rangeGroups: DownloadRangeGroup[];
  status: DownloadStatus;
  message: string;
  error: string;
  busy: boolean;
  canDownload: boolean;
  saveDescription: string;
  show: (preferred?: string) => void;
  setFrom: (key: string, value: number) => void;
  setTo: (key: string, value: number) => void;
  setInterval: (key: string, value: string) => void;
  download: () => Promise<void>;
  cancel: () => void;
  close: () => void;
  toggleSource: (id: string) => void;
  toggleAll: () => void;
  reload: () => void;
}

function rangeKey(source: DownloadSource): string { return source.rangeKey ?? source.id; }

/** Owns file selection, distinct timestep ranges, and one cancellable batch lifetime. */
export function useSidebarDownload(ownerKey: string, getSources: () => DownloadSource[]): SidebarDownloadController {
  const [open, setOpen] = useState(false);
  const [sources, setSources] = useState<DownloadSource[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [rangeGroups, setRangeGroups] = useState<DownloadRangeGroup[]>([]);
  const [status, setStatus] = useState<DownloadStatus>('idle');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const active = useRef<AbortController | null>(null);
  const selection = useRef<DownloadSource[]>([]);
  const ranges = useRef(new Map<string, DownloadRangeGroup>());
  const getSourcesRef = useRef(getSources);
  getSourcesRef.current = getSources;

  const cancel = useCallback(() => {
    active.current?.abort(); active.current = null;
    setStatus('cancelled'); setMessage('다운로드를 취소했습니다.'); setError('');
  }, []);

  useEffect(() => {
    const reset = () => {
      active.current?.abort(); active.current = null;
      selection.current = []; ranges.current.clear();
      setOpen(false); setSources([]); setSelectedIds([]); setRangeGroups([]);
      setStatus('idle'); setMessage(''); setError('');
    };
    reset();
    const unsubscribe = subscribeAuthSessionChanged(reset);
    return () => { active.current?.abort(); active.current = null; unsubscribe(); };
  }, [ownerKey]);

  const load = useCallback(async (nextSources: DownloadSource[], refreshKeys: string[] = [], reconfirm = false) => {
    active.current?.abort();
    const controller = new AbortController(); active.current = controller;
    selection.current = nextSources;
    setSelectedIds(nextSources.map(source => source.id)); setRangeGroups([]);
    setError(''); setMessage(nextSources.length ? 'timestep 목록을 불러오는 중…' : '다운로드할 파일을 선택해 주세요.');
    setStatus(nextSources.length ? 'loading' : 'idle');
    try {
      const unavailable = nextSources.find(source => source.unavailableReason);
      if (unavailable) throw new Error(`${unavailable.label}: ${unavailable.unavailableReason}`);
      const nextGroups: DownloadRangeGroup[] = [];
      for (const source of nextSources) {
        const key = rangeKey(source);
        if (nextGroups.some(group => group.key === key)) continue;
        const cached = ranges.current.get(key);
        if (refreshKeys.includes(key)) ranges.current.delete(key);
        const canReuse = cached && !refreshKeys.includes(key)
          && (!cached.catalog.integrated || Date.parse(cached.catalog.integrated.snapshotExpiresAt) > Date.now());
        const catalog = canReuse ? cached.catalog : await source.loadCatalog(controller.signal);
        if (controller.signal.aborted || active.current !== controller) return;
        const retains = cached && cached.from !== null && cached.to !== null
          && catalog.timesteps.includes(cached.from) && catalog.timesteps.includes(cached.to);
        const group = { key, catalog, from: retains ? cached.from : catalog.timesteps[0] ?? null,
          to: retains ? cached.to : catalog.timesteps.at(-1) ?? null, selectedCount: 0,
          intervalInput: cached?.intervalInput ?? '1' };
        ranges.current.set(key, group); nextGroups.push(group);
      }
      if (controller.signal.aborted || active.current !== controller) return;
      setRangeGroups(nextGroups); setStatus(nextSources.length ? 'ready' : 'idle');
      if (nextSources.length) setMessage(reconfirm ? '목록이 갱신되었습니다. 범위를 확인한 뒤 다시 다운로드해 주세요.' : '');
    } catch (failure) {
      if (controller.signal.aborted || active.current !== controller) return;
      setStatus('error'); setMessage(''); setError(describeDownloadError(failure));
    } finally { if (active.current === controller) active.current = null; }
  }, []);

  const show = useCallback((preferred?: string) => {
    const next = getSourcesRef.current();
    ranges.current.clear(); setSources(next); setOpen(true);
    const first = next.find(item => item.id === preferred) ?? next.find(item => !item.unavailableReason);
    void load(first && !first.unavailableReason ? [first] : []);
    if (first?.unavailableReason) setError(`${first.label}: ${first.unavailableReason}`);
  }, [load]);

  const groups = rangeGroups.map(group => {
    const selected = sources.filter(source => selectedIds.includes(source.id) && rangeKey(source) === group.key);
    const singleTimestep = selected.length > 0 && selected.every(source => source.singleTimestep);
    const mixedSingleTimestep = !singleTimestep && selected.some(source => source.singleTimestep);
    const supportsCsvInterval = CSV_INTERVAL_ENABLED && selected.some(source => source.supportsCsvInterval);
    const interval = supportsCsvInterval ? Number(group.intervalInput) : 1;
    const intervalError = supportsCsvInterval && (!/^[0-9]+$/.test(group.intervalInput) || !isDownloadInterval(interval))
      ? '1~2147483647 사이의 정수를 입력해 주세요.' : '';
    let selectedCount = 0;
    let fullCount = 0;
    if (group.from !== null && (singleTimestep || group.to !== null)) {
      try {
        const range = { from: group.from, to: singleTimestep ? group.from : group.to! };
        fullCount = selectDownloadTimesteps(group.catalog.timesteps, range).length;
        if (!intervalError) selectedCount = selectDownloadTimesteps(group.catalog.timesteps, { ...range, interval }).length;
      } catch { /* Invalid boundaries keep downloads disabled until a valid selection is made. */ }
    }
    return { ...group, singleTimestep, mixedSingleTimestep, supportsCsvInterval, interval, intervalError, selectedCount,
      otherCount: selected.some(source => !source.supportsCsvInterval) ? fullCount : undefined };
  });
  const busy = status === 'loading' || status === 'downloading';
  const canDownload = !busy && selectedIds.length > 0 && groups.length > 0
    && selection.current.every(source => !source.unavailableReason) && groups.every(group => group.selectedCount > 0);

  const download = async (): Promise<void> => {
    if (!canDownload || active.current) return;
    const controller = new AbortController(); active.current = controller;
    setStatus('downloading'); setError(''); setMessage('다운로드 준비 중…');
    try {
      const planned = selection.current.map(source => {
        const group = groups.find(item => item.key === rangeKey(source));
        if (!group || group.from === null || group.to === null) throw new Error('파일의 timestep 범위를 확인해 주세요.');
        return { source, catalog: group.catalog, range: { from: group.from, to: group.to,
          ...(group.supportsCsvInterval && source.supportsCsvInterval ? { interval: group.interval } : {}) } };
      });
      validateDownloadSelection(planned);
      const canStream = planned.length > 1 || !!planned[0]?.source.stream;
      if (supportsDirectFileSave() && canStream) {
        // Invoke before any data await: the OS picker requires this click's activation.
        const filename = planned.length > 1 ? 'visualization_data.zip' : planned[0].source.stream!.filename(planned[0].range);
        const sink = await openDownloadFile(filename, controller.signal);
        await streamDownloadSelection(planned, sink, controller.signal, progress => {
          if (active.current === controller && !controller.signal.aborted) setMessage(progress);
        });
        if (active.current === controller && !controller.signal.aborted) {
          setStatus('saved'); setMessage('파일 저장을 완료했습니다.');
        }
        return;
      }
      const result = await downloadSelection(planned, controller.signal, progress => {
        if (active.current === controller && !controller.signal.aborted) setMessage(progress);
      });
      if (controller.signal.aborted || active.current !== controller) return;
      saveDownload(result); setStatus('saved'); setMessage('파일 저장을 시작했습니다.');
    } catch (failure) {
      if (controller.signal.aborted || active.current !== controller) return;
      const cause = failure instanceof DownloadSelectionError ? failure.failure : failure;
      if (cause !== null && typeof cause === 'object' && 'name' in cause && cause.name === 'AbortError') {
        setStatus('cancelled'); setMessage('다운로드를 취소했습니다.'); return;
      }
      if (failure instanceof DownloadSelectionError && cause instanceof ApiError && cause.status === 409
        && ['INTEGRATED_DATA_SNAPSHOT_EXPIRED', 'INTEGRATED_DATA_SNAPSHOT_CHANGED'].includes(cause.code)) {
        await load(selection.current, [rangeKey(failure.source)], true);
      } else {
        setStatus('error'); setMessage('');
        setError(`${failure instanceof DownloadSelectionError ? `${failure.source.label}: ` : ''}${describeDownloadError(cause)}`);
      }
    } finally { if (active.current === controller) active.current = null; }
  };

  const setBoundary = (key: string, boundary: 'from' | 'to', value: number): void => {
    if (busy) return;
    const current = ranges.current.get(key);
    if (!current || !current.catalog.timesteps.includes(value)) return;
    const selected = selection.current.filter(source => rangeKey(source) === key);
    const singleTimestep = selected.length > 0 && selected.every(source => source.singleTimestep);
    const next = singleTimestep && boundary === 'from'
      ? { ...current, from: value, to: value } : { ...current, [boundary]: value };
    ranges.current.set(key, next);
    setRangeGroups(previous => previous.map(group => group.key === key ? next : group));
    setError(''); setMessage(''); setStatus('ready');
  };

  const availableSources = sources.filter(source => !source.unavailableReason);
  const allSelected = availableSources.length > 0 && availableSources.every(source => selectedIds.includes(source.id));
  const selectedSources = sources.filter(source => selectedIds.includes(source.id));
  return { open, show, sources, selectedIds, allSelected, rangeGroups: groups, status, message, error, busy, canDownload,
    saveDescription: supportsDirectFileSave() && (selectedSources.length > 1 || !!selectedSources[0]?.stream)
      ? '저장 위치를 먼저 선택합니다. CSV는 순차 저장하며 최대 256 MiB까지 가능합니다. 모든 처리가 성공해야 저장이 완료됩니다.'
      : '이 브라우저 또는 파일 형식은 메모리에서 파일을 준비한 뒤 저장합니다. 최대 256 MiB까지 가능하며 큰 범위는 나누어 선택해 주세요.',
    selectionLabel: selectedSources.length === 1 ? selectedSources[0].label : selectedSources.length ? `${selectedSources.length}개 파일 선택됨` : '파일을 선택해 주세요',
    description: selectedSources.length === 1 ? selectedSources[0].description : selectedSources.length ? '선택한 파일을 하나의 ZIP으로 저장합니다. 같은 timestep 기준을 사용하는 파일에는 같은 범위가 적용됩니다.' : '',
    setFrom: (key, value) => setBoundary(key, 'from', value), setTo: (key, value) => setBoundary(key, 'to', value), download, cancel,
    setInterval: (key, value) => {
      if (busy || !CSV_INTERVAL_ENABLED) return;
      const current = ranges.current.get(key);
      if (!current) return;
      const next = { ...current, intervalInput: value };
      ranges.current.set(key, next);
      setRangeGroups(previous => previous.map(group => group.key === key ? next : group));
      setError(''); setMessage(''); setStatus('ready');
    },
    close: () => { cancel(); setOpen(false); setRangeGroups([]); },
    toggleSource: id => {
      if (status === 'downloading') return;
      const next = sources.find(item => item.id === id);
      if (!next || next.unavailableReason) return;
      const ids = new Set(selection.current.map(item => item.id));
      if (ids.has(id)) ids.delete(id); else ids.add(id);
      void load(sources.filter(item => ids.has(item.id)));
    },
    toggleAll: () => {
      if (status !== 'downloading') void load(allSelected ? [] : availableSources);
    },
    reload: () => { if (!busy) void load(selection.current, selection.current.map(rangeKey)); },
  };
}

/** Service errors describe recovery without confusing input, source, and output size limits. */
export function describeDownloadError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401 || error.status === 403) return '로그인 상태와 접근 권한을 확인해 주세요.';
    if (error.status === 409 && error.code === 'INTEGRATED_DATA_NOT_READY') return '파일이 아직 준비되지 않았습니다. 잠시 후 목록을 다시 확인해 주세요.';
    if (error.status === 404) return '현재 파일 또는 결과가 없습니다. 목록을 다시 확인해 주세요.';
    if (error.status === 422) return '범위 또는 목록 cursor가 유효하지 않습니다. 목록을 새로고침하고 범위를 다시 선택해 주세요.';
    if (error.status === 502 || error.status === 503) return '데이터 서버가 일시적으로 응답하지 않습니다. 잠시 후 다시 시도해 주세요.';
    if (error.status === 413) return `${error.message}${error.details?.limitKind ? ` (제한: ${String(error.details.limitKind)})` : ''}`;
    return error.message;
  }
  if (error instanceof Error && error.name === 'TimeoutError') return '응답 대기 시간이 지났습니다. 다시 시도해 주세요.';
  return error instanceof Error ? error.message : '다운로드에 실패했습니다. 다시 시도해 주세요.';
}
