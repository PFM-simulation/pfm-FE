'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Gauge,
  Loader2,
  Pause,
  Play,
  Repeat2,
  RotateCcw,
  SkipBack,
  SkipForward,
} from 'lucide-react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { parseCustomFieldSelection } from './vtkCustomField';
import styles from './VtkPlaybackDialog.module.css';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import type { VtkCacheStrategy } from './vtkCachePreferences';
import type { VtkGridConfiguration } from './vtkGridPlaceholder';
import {
  getVtkPlaybackFrameDuration,
  isValidVtkPlaybackSpeed,
  VTK_PLAYBACK_DEFAULT_SPEED,
  VTK_PLAYBACK_MIN_SPEED,
  VTK_PLAYBACK_MAX_SPEED,
  selectVtkPlaybackTimesteps,
  type VtkPlaybackRangeError,
} from './vtkPlayback';
import type {
  VtkGeometryDetail,
  VtkRenderResolutionScale,
  VtkResolvedRenderingBackend,
} from './vtkRenderingPreferences';
import { VtkResultViewer } from './VtkResultViewer';
import { VtkModelPreparation } from './vtkModelPreparation';
import { useVtkSliderScrub } from './useVtkSliderScrub';
import { useVtkPlaybackBuffer } from './useVtkPlaybackBuffer';


interface VtkPlaybackSession {
  id: number;
  timesteps: number[];
}

interface VtkPlaybackDialogProps {
  resultId: string;
  fieldName: string;
  timesteps: number[];
  currentTimestep: number | null;
  initialGrid?: VtkGridConfiguration | null;
  cacheStrategy?: VtkCacheStrategy;
  geometryDetail?: VtkGeometryDetail;
  renderingBackend?: VtkResolvedRenderingBackend;
  renderResolutionScale?: VtkRenderResolutionScale;
  fieldsAvailable: string[];
}

function getPlaybackErrorMessage(
  error: VtkPlaybackRangeError,
  t: (key: string) => string,
): string {
  return t(`simulation2.vtk.playback.error.${error}`);
}

function VtkPlaybackPlayer({
  open,
  session,
  resultId,
  fieldName,
  initialGrid,
  cacheStrategy,
  geometryDetail,
  renderingBackend,
  renderResolutionScale,
  fieldsAvailable,
  onOpenChange,
}: {
  open: boolean;
  session: VtkPlaybackSession;
  resultId: string;
  fieldName: string;
  initialGrid?: VtkGridConfiguration | null;
  cacheStrategy?: VtkCacheStrategy;
  geometryDetail?: VtkGeometryDetail;
  renderingBackend?: VtkResolvedRenderingBackend;
  renderResolutionScale?: VtkRenderResolutionScale;
  fieldsAvailable: string[];
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useOptionalLanguage();
  const selectedField = parseCustomFieldSelection(fieldName, fieldsAvailable);
  const displayFieldName = selectedField?.ok ? selectedField.spec.displayName : fieldName;
  const [frameIndex, setFrameIndex] = useState(0);
  const [renderedTimestep, setRenderedTimestep] = useState<number | null>(null);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isLooping, setIsLooping] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(VTK_PLAYBACK_DEFAULT_SPEED);
  const [speedDraft, setSpeedDraft] = useState(String(VTK_PLAYBACK_DEFAULT_SPEED));
  const [failedTimestep, setFailedTimestep] = useState<number | null>(null);
  const [viewerRetryKey, setViewerRetryKey] = useState(0);
  const renderedAtRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const currentTimestep = session.timesteps[frameIndex] ?? session.timesteps[0];
  const modelPreparation = useMemo(() => new VtkModelPreparation(), []);
  useEffect(() => () => modelPreparation.dispose(), [modelPreparation]);
  const buffer = useVtkPlaybackBuffer({
    currentTimestep,
    modelPreparation,
    geometryDetail,
    isLooping,
    resultId,
    fieldName,
    fieldsAvailable,
    timesteps: session.timesteps,
    enabled: open,
  });

  const nextFrameIndex = useMemo(() => {
    if (frameIndex < session.timesteps.length - 1) return frameIndex + 1;
    return isLooping ? 0 : null;
  }, [frameIndex, isLooping, session.timesteps.length]);
  const nextTimestep = nextFrameIndex === null ? null : session.timesteps[nextFrameIndex];
  const isNextFrameSettled = nextTimestep === null
    || buffer.readyTimesteps.has(nextTimestep)
    || buffer.failedTimesteps.has(nextTimestep);
  const isBuffering = isPlaying && (
    renderedTimestep !== currentTimestep
    || (nextFrameIndex !== null && !isNextFrameSettled)
  );

  const clearPlaybackTimer = useCallback(() => {
    if (timerRef.current === null) return;
    window.clearTimeout(timerRef.current);
    timerRef.current = null;
  }, []);

  useEffect(() => {
    clearPlaybackTimer();
    setFrameIndex(0);
    setRenderedTimestep(null);
    setIsPlaying(true);
    setIsLooping(false);
    setPlaybackSpeed(VTK_PLAYBACK_DEFAULT_SPEED);
    setSpeedDraft(String(VTK_PLAYBACK_DEFAULT_SPEED));
    setFailedTimestep(null);
    setViewerRetryKey(0);
  }, [clearPlaybackTimer, session.id]);

  useEffect(() => () => clearPlaybackTimer(), [clearPlaybackTimer]);

  useEffect(() => {
    clearPlaybackTimer();
    if (!open || !isPlaying || failedTimestep === currentTimestep) return undefined;
    if (renderedTimestep !== currentTimestep || !isNextFrameSettled) return undefined;

    if (nextFrameIndex === null) {
      setIsPlaying(false);
      return undefined;
    }

    timerRef.current = window.setTimeout(() => {
      setRenderedTimestep(null);
      setFailedTimestep(null);
      setFrameIndex(nextFrameIndex);
    }, Math.max(0, getVtkPlaybackFrameDuration(playbackSpeed) - (performance.now() - renderedAtRef.current)));

    return clearPlaybackTimer;
  }, [
    clearPlaybackTimer,
    currentTimestep,
    failedTimestep,
    isNextFrameSettled,
    isPlaying,
    nextFrameIndex,
    open,
    playbackSpeed,
    renderedTimestep,
  ]);

  const seekToFrame = useCallback((nextIndex: number) => {
    const boundedIndex = Math.min(
      session.timesteps.length - 1,
      Math.max(0, Math.trunc(nextIndex)),
    );
    clearPlaybackTimer();
    setIsPlaying(false);
    setRenderedTimestep(null);
    setFailedTimestep(null);
    setFrameIndex(boundedIndex);
  }, [clearPlaybackTimer, session.timesteps.length]);

  const scrub = useVtkSliderScrub(frameIndex, seekToFrame);

  const handleRetryFrame = () => {
    setFailedTimestep(null);
    setRenderedTimestep(null);
    setViewerRetryKey(previous => previous + 1);
  };

  const handleDialogKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const target = event.target;
    if (target instanceof HTMLInputElement || target instanceof HTMLButtonElement) return;
    if (target instanceof HTMLElement && ['combobox', 'slider'].includes(target.getAttribute('role') ?? '')) return;

    if (event.key === ' ') {
      event.preventDefault();
      setIsPlaying(previous => !previous);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      seekToFrame(frameIndex - 1);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      seekToFrame(frameIndex + 1);
    }
  };

  const bufferProgress = buffer.totalCount === 0
    ? 0
    : Math.round((buffer.completedCount / buffer.totalCount) * 100);
  const playerStatus = failedTimestep === currentTimestep
    ? t('simulation2.vtk.playback.statusFailed')
    : isBuffering
      ? t('simulation2.vtk.playback.statusBuffering')
      : isPlaying
        ? t('simulation2.vtk.playback.statusPlaying')
        : t('simulation2.vtk.playback.statusPaused');

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={`${styles.player} flex h-[90dvh] w-[96vw] max-w-[1440px] flex-col gap-0 overflow-hidden p-0 sm:max-w-[1440px]`}
        onKeyDown={handleDialogKeyDown}
      >
        <DialogHeader className={`${styles.header} shrink-0 border-b border-[var(--pfm-border,#d9e2ec)] px-6 py-4 pr-14`}>
          <DialogTitle>{t('simulation2.vtk.playback.playerTitle')}</DialogTitle>
          <DialogDescription>
            {displayFieldName} · {session.timesteps[0]}–{session.timesteps[session.timesteps.length - 1]}
          </DialogDescription>
        </DialogHeader>

        <div className="relative min-h-0 flex-1 bg-[#060709]">
          <VtkResultViewer
            key={`${session.id}-${viewerRetryKey}`}
            resultId={resultId}
            jobStatus={null}
            fieldName={fieldName}
            initialGrid={initialGrid}
            initialTimestep={currentTimestep}
            requestedTimestep={currentTimestep}
            cacheStrategy={cacheStrategy}
            modelPreparation={modelPreparation}
            prefetchTimesteps={false}
            geometryDetail={geometryDetail}
            renderingBackend={renderingBackend}
            renderResolutionScale={renderResolutionScale}
            fieldsAvailable={fieldsAvailable}
            onFieldChange={() => undefined}
            onCurrentTimestepRendered={timestep => {
              if (timestep !== currentTimestep) return;
              renderedAtRef.current = performance.now();
              setRenderedTimestep(timestep);
              setFailedTimestep(null);
            }}
            onCurrentTimestepLoadError={timestep => {
              if (timestep !== currentTimestep) return;
              setFailedTimestep(timestep);
              setIsPlaying(false);
            }}
            showViewerChrome={false}
            showAnalysisShortcuts={false}
            fillContainer
          />

          <div
            className="pointer-events-none absolute left-4 top-4 rounded-md bg-slate-950/75 px-3 py-1.5 text-xs font-medium text-white shadow-sm backdrop-blur"
            aria-live="polite"
          >
            {playerStatus}
          </div>
        </div>

        <div className={`${styles.controls} shrink-0 space-y-3 border-t border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] px-5 py-4`}>
          <div className="flex items-center gap-3">
            <span className="w-20 shrink-0 font-mono text-xs tabular-nums text-[var(--pfm-text-muted,#5d6b7c)]">
              {frameIndex + 1} / {session.timesteps.length}
            </span>
            <Slider
              aria-label={t('simulation2.vtk.playback.timeline')}
              min={0}
              max={Math.max(0, session.timesteps.length - 1)}
              step={1}
              value={[scrub.value]}
              valueText={String(session.timesteps[scrub.value])}
              onPointerDownCapture={() => { setIsPlaying(false); scrub.start(); }}
              onPointerCancel={scrub.cancel}
              onLostPointerCapture={scrub.finish}
              onBlur={scrub.finish}
              onValueChange={value => scrub.change(value[0] ?? 0)}
              onValueCommit={value => scrub.commit(value[0] ?? 0)}
            />
            <span className="w-24 shrink-0 text-right font-mono text-xs tabular-nums">
              {t('simulation2.vtk.statusTimestep')} {currentTimestep}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="icon"
              title={t('simulation2.vtk.playback.restart')}
              aria-label={t('simulation2.vtk.playback.restart')}
              onClick={() => {
                seekToFrame(0);
                setIsPlaying(true);
              }}
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              title={t('simulation2.vtk.previous')}
              aria-label={t('simulation2.vtk.previous')}
              disabled={frameIndex === 0}
              onClick={() => seekToFrame(frameIndex - 1)}
            >
              <SkipBack className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              size="icon"
              title={isPlaying ? t('simulation2.vtk.playback.pause') : t('simulation2.vtk.playback.play')}
              aria-label={isPlaying ? t('simulation2.vtk.playback.pause') : t('simulation2.vtk.playback.play')}
              onClick={() => setIsPlaying(previous => !previous)}
            >
              {isPlaying
                ? <Pause className="h-4 w-4" aria-hidden="true" />
                : <Play className="h-4 w-4" aria-hidden="true" />}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              title={t('simulation2.vtk.next')}
              aria-label={t('simulation2.vtk.next')}
              disabled={frameIndex >= session.timesteps.length - 1}
              onClick={() => seekToFrame(frameIndex + 1)}
            >
              <SkipForward className="h-4 w-4" aria-hidden="true" />
            </Button>

            {failedTimestep === currentTimestep && (
              <Button type="button" variant="destructive" size="sm" onClick={handleRetryFrame}>
                {t('simulation2.vtk.playback.retryFrame')}
              </Button>
            )}

            <div className="ml-auto flex flex-wrap items-center gap-3">
              <div className="flex min-w-44 items-center gap-2" title={t('simulation2.vtk.playback.bufferProgress')}>
                {buffer.isComplete
                  ? <Gauge className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                  : <Loader2 className="h-4 w-4 animate-spin text-[var(--pfm-primary,#07539a)] motion-reduce:animate-none" aria-hidden="true" />}
                <Progress value={bufferProgress} className="h-1.5 w-24" />
                <span className="text-xs tabular-nums text-[var(--pfm-text-muted,#5d6b7c)]">
                  {buffer.completedCount}/{buffer.totalCount}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <Repeat2 className="h-4 w-4" aria-hidden="true" />
                <Label htmlFor={`vtk-playback-loop-${session.id}`} className="text-xs">
                  {t('simulation2.vtk.playback.loop')}
                </Label>
                <Switch
                  id={`vtk-playback-loop-${session.id}`}
                  checked={isLooping}
                  onCheckedChange={setIsLooping}
                />
              </div>

              <div className="flex flex-col gap-1">
                <Label htmlFor={`vtk-playback-rate-${session.id}`} className="text-xs">{t('simulation2.vtk.playback.speed')}</Label>
                <Input id={`vtk-playback-rate-${session.id}`} type="number" inputMode="decimal" step="any"
                  min={VTK_PLAYBACK_MIN_SPEED} max={VTK_PLAYBACK_MAX_SPEED}
                  className="h-9 w-28" value={speedDraft}
                  aria-invalid={!isValidVtkPlaybackSpeed(Number(speedDraft))}
                  aria-describedby={`vtk-playback-rate-hint-${session.id}`}
                  title={t('simulation2.vtk.playback.speedHint')}
                  onChange={event => {
                    const value = event.target.value;
                    setSpeedDraft(value);
                    const rate = Number(value);
                    if (isValidVtkPlaybackSpeed(rate)) setPlaybackSpeed(rate);
                  }}
                  onBlur={() => setSpeedDraft(String(playbackSpeed))} />
                <span id={`vtk-playback-rate-hint-${session.id}`} className="text-xs text-[var(--pfm-text-muted)]">{t('simulation2.vtk.playback.speedHint')}</span>
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function VtkPlaybackDialog({
  resultId,
  fieldName,
  timesteps,
  currentTimestep,
  initialGrid = null,
  cacheStrategy,
  geometryDetail,
  renderingBackend,
  renderResolutionScale,
  fieldsAvailable,
}: VtkPlaybackDialogProps) {
  const { t } = useOptionalLanguage();
  const [configurationOpen, setConfigurationOpen] = useState(false);
  const [playbackSession, setPlaybackSession] = useState<VtkPlaybackSession | null>(null);
  const [startTimestepDraft, setStartTimestepDraft] = useState('');
  const [endTimestepDraft, setEndTimestepDraft] = useState('');
  const [pivotDraft, setPivotDraft] = useState('1');
  const [configurationError, setConfigurationError] = useState<string | null>(null);
  const nextSessionIdRef = useRef(1);
  const hasPlayableRange = timesteps.length >= 2;


  const openConfiguration = () => {
    const defaultStart = currentTimestep !== null && timesteps.includes(currentTimestep)
      ? currentTimestep
      : timesteps[0];
    setStartTimestepDraft(defaultStart === undefined ? '' : String(defaultStart));
    setEndTimestepDraft(timesteps.length === 0 ? '' : String(timesteps[timesteps.length - 1]));
    setPivotDraft('1');
    setConfigurationError(null);
    setConfigurationOpen(true);
  };

  const startPlayback = () => {
    const selection = selectVtkPlaybackTimesteps(timesteps, {
      startTimestep: Number(startTimestepDraft),
      endTimestep: Number(endTimestepDraft),
      pivot: Number(pivotDraft),
    });
    if (selection.error) {
      setConfigurationError(getPlaybackErrorMessage(selection.error, t));
      return;
    }

    setConfigurationOpen(false);
    setPlaybackSession({
      id: nextSessionIdRef.current,
      timesteps: selection.timesteps,
    });
    nextSessionIdRef.current += 1;
  };


  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-9 shrink-0 gap-1.5"
        aria-label={t('simulation2.vtk.playback.button')}
        title={hasPlayableRange
          ? t('simulation2.vtk.playback.openConfiguration')
          : t('simulation2.vtk.playback.unavailable')}
        disabled={!hasPlayableRange}
        onClick={openConfiguration}
      >
        <Play className="h-4 w-4" aria-hidden="true" />
        <span className={styles.triggerLabel}>{t('simulation2.vtk.playback.button')}</span>
      </Button>

      <Dialog open={configurationOpen} onOpenChange={setConfigurationOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{t('simulation2.vtk.playback.configurationTitle')}</DialogTitle>
            <DialogDescription>
              {t('simulation2.vtk.playback.configurationDescription')}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 py-2 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="vtk-playback-start">{t('simulation2.vtk.playback.start')}</Label>
              <Select value={startTimestepDraft} onValueChange={setStartTimestepDraft}>
                <SelectTrigger id="vtk-playback-start">
                  <SelectValue>{startTimestepDraft}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {timesteps.map(timestep => (
                    <SelectItem key={timestep} value={String(timestep)}>{String(timestep)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="vtk-playback-end">{t('simulation2.vtk.playback.end')}</Label>
              <Select value={endTimestepDraft} onValueChange={setEndTimestepDraft}>
                <SelectTrigger id="vtk-playback-end">
                  <SelectValue>{endTimestepDraft}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {timesteps.map(timestep => (
                    <SelectItem key={timestep} value={String(timestep)}>{String(timestep)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="vtk-playback-pivot">{t('simulation2.vtk.playback.pivot')}</Label>
              <Input
                id="vtk-playback-pivot"
                name="playbackPivot"
                type="number"
                inputMode="numeric"
                min={1}
                max={Math.max(1, timesteps.length)}
                step={1}
                value={pivotDraft}
                aria-invalid={configurationError ? true : undefined}
                onChange={event => {
                  setPivotDraft(event.target.value);
                  if (configurationError) setConfigurationError(null);
                }}
              />
              <p className="text-xs text-[var(--pfm-text-muted,#5d6b7c)]">
                {t('simulation2.vtk.playback.pivotDescription')}
              </p>
            </div>
          </div>

          {configurationError && (
            <p role="alert" className="text-sm text-destructive">{configurationError}</p>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfigurationOpen(false)}>
              {t('simulation2.vtk.playback.cancel')}
            </Button>
            <Button type="button" onClick={startPlayback}>
              <Play className="mr-2 h-4 w-4" aria-hidden="true" />
              {t('simulation2.vtk.playback.startPlayback')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {playbackSession && (
        <VtkPlaybackPlayer
          key={`${playbackSession.id}:${resultId}:${fieldName}`}
          open
          session={playbackSession}
          resultId={resultId}
          fieldName={fieldName}
          initialGrid={initialGrid}
          cacheStrategy={cacheStrategy}
          geometryDetail={geometryDetail}
          renderingBackend={renderingBackend}
          renderResolutionScale={renderResolutionScale}
          fieldsAvailable={fieldsAvailable}
          onOpenChange={open => {
            if (!open) setPlaybackSession(null);
          }}
        />
      )}
    </>
  );
}
