'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { LocalVtkGeometry } from '@/components/simulation/viewer/localVtkFiles';
import {
  commonLocalVtkFields, createLocalVtkSeries, localVtkFieldKey, localVtkFieldRange, readLocalVtkFrame,
  type LocalVtkSeries,
} from '@/components/simulation/viewer/localVtkSeries';

/** Commits a frame only after successful parsing; failed/stale selections preserve the prior frame. */
export function useLocalVtkUpload(active = true) {
  const generationRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const selectedFilesRef = useRef<File[]>([]);
  const [series, setSeries] = useState<LocalVtkSeries>({ frames: [], canCombineFiles: false });
  const [geometry, setGeometry] = useState<LocalVtkGeometry[]>([]);
  const [frameIndex, setFrameIndex] = useState(0);
  const [fieldKey, setFieldKey] = useState('');
  const [component, setComponent] = useState(0);
  const [combined, setCombined] = useState(false);
  const [datasetVersion, setDatasetVersion] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [renderReady, setRenderReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fields = useMemo(() => commonLocalVtkFields(geometry), [geometry]);
  const selectedField = fields.find(field => localVtkFieldKey(field) === fieldKey);
  const times = geometry.map(piece => piece.physicalTime);
  const inconsistentTime = times.some(time => time !== null) && !times.every(time => time === times[0]);
  const physicalTime = times.length && times.every(time => time !== null && time === times[0]) ? times[0] : null;

  useEffect(() => () => { generationRef.current += 1; abortRef.current?.abort(); }, []);
  useEffect(() => { if (!active) setIsPlaying(false); }, [active]);

  const commitGeometry = useCallback((next: LocalVtkGeometry[]) => {
    const common = commonLocalVtkFields(next);
    setGeometry(next);
    setFieldKey(previous => common.some(field => localVtkFieldKey(field) === previous) ? previous : common[0] ? localVtkFieldKey(common[0]) : '');
    setComponent(previous => previous < (common.find(field => localVtkFieldKey(field) === fieldKey)?.components ?? 1) ? previous : 0);
    setRenderReady(false);
  }, [fieldKey]);

  const selectFiles = useCallback(async (selected: FileList | File[], combine = false) => {
    const files = Array.from(selected);
    if (files.length === 0) return;
    const generation = ++generationRef.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setIsLoading(true); setIsPlaying(false); setError(null);
    try {
      const nextSeries = await createLocalVtkSeries(files, combine);
      const next = await readLocalVtkFrame(nextSeries.frames[0], controller.signal);
      if (generation !== generationRef.current) return;
      selectedFilesRef.current = files;
      setSeries(nextSeries); setFrameIndex(0); setCombined(combine);
      setDatasetVersion(previous => previous + 1);
      commitGeometry(next);
    } catch (cause) {
      if (generation === generationRef.current) setError(cause instanceof Error ? cause.message : '파일의 VTK 형식과 조각 구성을 확인하세요.');
    } finally {
      if (generation === generationRef.current) setIsLoading(false);
    }
  }, [commitGeometry]);

  const selectFrame = useCallback(async (index: number) => {
    if (!Number.isInteger(index) || !series.frames[index]) return;
    const generation = ++generationRef.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setIsLoading(true); setError(null);
    try {
      const next = await readLocalVtkFrame(series.frames[index], controller.signal);
      if (generation !== generationRef.current) return;
      commitGeometry(next); setFrameIndex(index);
    } catch (cause) {
      if (generation === generationRef.current) {
        setError(cause instanceof Error ? cause.message : '선택한 프레임의 파일을 확인하세요.');
        setIsPlaying(false);
      }
    } finally {
      if (generation === generationRef.current) setIsLoading(false);
    }
  }, [series, commitGeometry]);

  useEffect(() => {
    if (!active || !isPlaying || isLoading || !renderReady) return;
    if (frameIndex >= series.frames.length - 1) { setIsPlaying(false); return; }
    const timer = window.setTimeout(() => { void selectFrame(frameIndex + 1); }, 700);
    return () => window.clearTimeout(timer);
  }, [active, isPlaying, isLoading, renderReady, frameIndex, series.frames.length, selectFrame]);

  const selectField = useCallback((key: string) => {
    if (!fields.some(field => localVtkFieldKey(field) === key)) return;
    setFieldKey(key); setComponent(0); setRenderReady(false); setError(null);
  }, [fields]);
  const selectComponent = useCallback((value: number) => {
    if (!Number.isInteger(value) || value < 0 || value >= (selectedField?.components ?? 0)) return;
    setComponent(value); setRenderReady(false); setError(null);
  }, [selectedField]);
  const sceneReady = useCallback(() => setRenderReady(true), []);
  const sceneError = useCallback((message: string) => {
    setError(message); setIsPlaying(false); setRenderReady(true);
  }, []);
  const togglePlayback = () => {
    if (frameIndex === series.frames.length - 1 && !isPlaying) void selectFrame(0);
    setIsPlaying(previous => !previous);
  };

  const range = useMemo(() => localVtkFieldRange(geometry, fieldKey, component), [geometry, fieldKey, component]);
  const omittedFields = geometry.some(piece => piece.fields.length !== fields.length);

  return {
    range, omittedFields, inconsistentTime, datasetVersion, geometry, series, frameIndex, fields, fieldKey, selectedField, component, combined, physicalTime,
    isLoading, isPlaying, renderReady, error, selectFiles, selectFrame, selectField, selectComponent,
    sceneReady, sceneError, togglePlayback,
    setCombined: (combine: boolean) => selectFiles(selectedFilesRef.current, combine),
  };
}
