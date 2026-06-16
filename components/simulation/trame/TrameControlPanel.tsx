'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, RotateCcw, ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, AlertCircle } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

import { getLabserverClient } from '@/lib/api/labserver';
import { describeLabserverError, type LabserverErrorPresentation } from '@/lib/api/labserverErrors';
import type {
  CameraPreset,
  Representation,
  ScalarRangeMode,
  TimeState,
  ViewState,
} from '@/lib/api/labserverTrameClient';
import { VISUALIZATION_COLORMAPS } from '../visualizationConstants';

const CAMERA_PRESETS: CameraPreset[] = ['xy', 'xz', 'yz', 'iso', 'top', 'front', 'default'];
const REPRESENTATIONS: Representation[] = ['surface', 'surface_with_edges', 'wireframe', 'points', 'volume'];
const SCALAR_RANGE_MODES: ScalarRangeMode[] = ['global', 'current_timestep', 'custom'];

const REPRESENTATION_LABELS: Record<Representation, string> = {
  surface: 'Surface',
  surface_with_edges: 'Surface + Edges',
  wireframe: 'Wireframe',
  points: 'Points',
  volume: 'Volume',
};

const SCALAR_RANGE_MODE_LABELS: Record<ScalarRangeMode, string> = {
  global: '전역(global)',
  current_timestep: '현재 timestep',
  custom: '사용자 지정',
};

export function parseCustomScalarRange(customMin: string, customMax: string): [number, number] | null {
  const trimmedMin = customMin.trim();
  const trimmedMax = customMax.trim();
  const min = trimmedMin === '' ? NaN : Number(trimmedMin);
  const max = trimmedMax === '' ? NaN : Number(trimmedMax);

  if (!Number.isFinite(min) || !Number.isFinite(max) || min >= max) {
    return null;
  }

  return [min, max];
}

interface TrameControlPanelProps {
  sessionId: string;
  /** workflow 메타데이터에서 온 field 힌트. 없으면 view-state의 field만 노출. */
  fieldsAvailable?: string[];
  className?: string;
}

export function TrameControlPanel({ sessionId, fieldsAvailable, className }: TrameControlPanelProps) {
  const [viewState, setViewState] = useState<ViewState | null>(null);
  const [timeState, setTimeState] = useState<TimeState | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<LabserverErrorPresentation | null>(null);
  const [customMin, setCustomMin] = useState('');
  const [customMax, setCustomMax] = useState('');

  // sessionId가 바뀌면 stale 응답을 무시하기 위한 토큰.
  const loadSeq = useRef(0);

  const handleError = useCallback((err: unknown) => {
    const presentation = describeLabserverError(err);
    if (presentation.logOnly) {
      console.warn('[trame] control panel schema error:', err);
    }
    setError(presentation);
  }, []);

  const sync = useCallback(async () => {
    const client = getLabserverClient();
    const seq = ++loadSeq.current;
    try {
      const [vs, ts] = await Promise.all([
        client.getViewState(sessionId),
        client.getTimeState(sessionId).catch(() => null),
      ]);
      if (seq !== loadSeq.current) return;
      setViewState(vs);
      setTimeState(ts);
      if (vs.scalar_range) {
        setCustomMin(String(vs.scalar_range[0]));
        setCustomMax(String(vs.scalar_range[1]));
      }
      setError(null);
    } catch (err) {
      if (seq !== loadSeq.current) return;
      handleError(err);
    }
  }, [sessionId, handleError]);

  useEffect(() => {
    setLoading(true);
    sync().finally(() => setLoading(false));
  }, [sync]);

  // 모든 변경은 mutation 실행 후 view-state/time-state를 재동기화한다(서버가 단일 진실원천).
  const runMutation = useCallback(
    async (fn: (client: ReturnType<typeof getLabserverClient>) => Promise<unknown>) => {
      setBusy(true);
      setError(null);
      try {
        await fn(getLabserverClient());
        await sync();
      } catch (err) {
        handleError(err);
      } finally {
        setBusy(false);
      }
    },
    [sync, handleError],
  );

  const fields = fieldsAvailable && fieldsAvailable.length > 0
    ? fieldsAvailable
    : viewState
      ? [viewState.field]
      : [];

  const disabled = loading || busy;

  if (loading && !viewState) {
    return (
      <div className={className}>
        <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          view-state 불러오는 중…
        </div>
      </div>
    );
  }

  if (!viewState) {
    return (
      <div className={className}>
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            {error ? `${error.title}: ${error.message}` : 'view-state를 불러오지 못했습니다.'}
            <Button variant="outline" size="sm" className="ml-3" onClick={() => void sync()}>
              다시 시도
            </Button>
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  const logScaleIneffective = viewState.log_scale && !viewState.effective_log_scale;

  return (
    <div className={className}>
      <div className="space-y-5">
        {error && (
          <Alert variant={error.retriable ? 'default' : 'destructive'}>
            <AlertCircle className="h-4 w-4" />
            <AlertDescription className="flex items-center gap-3">
              <span>{error.title}: {error.message}</span>
              {error.retriable && (
                <Button variant="outline" size="sm" onClick={() => void sync()}>다시 시도</Button>
              )}
            </AlertDescription>
          </Alert>
        )}

        {/* Field / Colormap */}
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label className="text-xs">Field</Label>
            <Select
              value={viewState.field}
              disabled={disabled || fields.length <= 1}
              onValueChange={(v) => runMutation((c) => c.setField(sessionId, v))}
            >
              <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                {fields.map((f) => <SelectItem key={f} value={f}>{f}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Colormap</Label>
            <Select
              value={viewState.colormap}
              disabled={disabled}
              onValueChange={(v) => runMutation((c) => c.setColormap(sessionId, v))}
            >
              <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                {VISUALIZATION_COLORMAPS.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Camera preset */}
        <div className="space-y-1.5">
          <Label className="text-xs">Camera preset</Label>
          <div className="flex flex-wrap gap-1.5">
            {CAMERA_PRESETS.map((preset) => (
              <Button
                key={preset}
                type="button"
                size="sm"
                variant="outline"
                disabled={disabled}
                onClick={() => runMutation((c) => c.applyCameraPreset(sessionId, preset))}
              >
                {preset}
              </Button>
            ))}
          </div>
        </div>

        {/* Representation */}
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label className="text-xs">Representation</Label>
            <Select
              value={viewState.representation}
              disabled={disabled}
              onValueChange={(v) => runMutation((c) => c.applyRepresentation(sessionId, { representation: v as Representation }))}
            >
              <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                {REPRESENTATIONS.map((r) => (
                  <SelectItem key={r} value={r}>{REPRESENTATION_LABELS[r]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Opacity · {viewState.opacity.toFixed(2)}</Label>
            <Slider
              value={[viewState.opacity]}
              min={0}
              max={1}
              step={0.05}
              disabled={disabled}
              onValueChange={([v]) => setViewState((prev) => (prev ? { ...prev, opacity: v } : prev))}
              onValueCommit={([v]) => runMutation((c) => c.applyRepresentation(sessionId, { opacity: v }))}
              className="py-2"
            />
          </div>
        </div>

        {/* Scalar range mode + custom range */}
        <div className="space-y-1.5">
          <Label className="text-xs">Scalar range mode</Label>
          <Select
            value={viewState.scalar_range_mode}
            disabled={disabled}
            onValueChange={(v) => runMutation((c) => c.applyRepresentation(sessionId, { scalar_range_mode: v as ScalarRangeMode }))}
          >
            <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
            <SelectContent>
              {SCALAR_RANGE_MODES.map((m) => (
                <SelectItem key={m} value={m}>{SCALAR_RANGE_MODE_LABELS[m]}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          {viewState.scalar_range_mode === 'custom' && (
            <div className="flex items-end gap-2 pt-1">
              <div className="flex-1 space-y-1">
                <Label className="text-[11px] text-muted-foreground">min</Label>
                <Input value={customMin} onChange={(e) => setCustomMin(e.target.value)} disabled={disabled} className="h-8" inputMode="decimal" />
              </div>
              <div className="flex-1 space-y-1">
                <Label className="text-[11px] text-muted-foreground">max</Label>
                <Input value={customMax} onChange={(e) => setCustomMax(e.target.value)} disabled={disabled} className="h-8" inputMode="decimal" />
              </div>
              <Button
                size="sm"
                disabled={disabled}
                onClick={() => {
                  const scalarRange = parseCustomScalarRange(customMin, customMax);
                  if (!scalarRange) {
                    setError({
                      kind: 'user_input',
                      status: 400,
                      title: '입력 오류',
                      message: 'min < max 인 숫자 범위를 입력하세요.',
                      retriable: false,
                      logOnly: false,
                    });
                    return;
                  }
                  void runMutation((c) => c.applyRepresentation(sessionId, { scalar_range: scalarRange }));
                }}
              >
                적용
              </Button>
            </div>
          )}
          {viewState.scalar_range && (
            <p className="text-[11px] text-muted-foreground">
              현재 범위: [{viewState.scalar_range[0]}, {viewState.scalar_range[1]}]
            </p>
          )}
        </div>

        {/* Log scale */}
        <div className="flex items-center justify-between rounded-md border p-3">
          <div>
            <Label className="text-xs">Log scale</Label>
            {logScaleIneffective && (
              <p className="text-[11px] text-amber-600 dark:text-amber-400">
                요청됨 — 단, 범위 min ≤ 0 이라 적용되지 않음(effective=false)
              </p>
            )}
          </div>
          <Switch
            checked={viewState.log_scale}
            disabled={disabled}
            onCheckedChange={(checked) => runMutation((c) => c.applyRepresentation(sessionId, { log_scale: checked }))}
          />
        </div>

        {/* Timestep */}
        {timeState && (
          <div className="space-y-1.5">
            <Label className="text-xs">
              Timestep · {timeState.current_timestep} / {timeState.total_timesteps}
            </Label>
            <div className="flex items-center gap-1.5">
              <Button size="icon" variant="outline" className="h-8 w-8" disabled={disabled} onClick={() => runMutation((c) => c.controlTime(sessionId, { action: 'first' }))} title="처음"><ChevronFirst className="h-4 w-4" /></Button>
              <Button size="icon" variant="outline" className="h-8 w-8" disabled={disabled} onClick={() => runMutation((c) => c.controlTime(sessionId, { action: 'previous' }))} title="이전"><ChevronLeft className="h-4 w-4" /></Button>
              <Slider
                value={[timeState.current_timestep]}
                min={0}
                max={Math.max(timeState.total_timesteps, 0)}
                step={1}
                disabled={disabled || timeState.total_timesteps <= 0}
                onValueChange={([v]) => setTimeState((prev) => (prev ? { ...prev, current_timestep: v } : prev))}
                onValueCommit={([v]) => runMutation((c) => c.controlTime(sessionId, { action: 'set', timestep: v }))}
                className="flex-1 py-2"
              />
              <Button size="icon" variant="outline" className="h-8 w-8" disabled={disabled} onClick={() => runMutation((c) => c.controlTime(sessionId, { action: 'next' }))} title="다음"><ChevronRight className="h-4 w-4" /></Button>
              <Button size="icon" variant="outline" className="h-8 w-8" disabled={disabled} onClick={() => runMutation((c) => c.controlTime(sessionId, { action: 'last' }))} title="마지막"><ChevronLast className="h-4 w-4" /></Button>
            </div>
          </div>
        )}

        <div className="flex items-center gap-2 pt-1">
          <Button variant="ghost" size="sm" disabled={disabled} onClick={() => void sync()}>
            {busy ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="mr-1 h-3.5 w-3.5" />}
            view-state 새로고침
          </Button>
        </div>
      </div>
    </div>
  );
}
