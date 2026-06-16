'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Camera,
  Download,
  Loader2,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

import { VISUALIZATION_COLORMAPS } from './visualizationConstants';

export { VISUALIZATION_COLORMAPS } from './visualizationConstants';

export type VisualizationControlAction =
  | 'field'
  | 'colormap'
  | 'timestep'
  | 'camera-reset'
  | 'rotate-left'
  | 'rotate-right'
  | 'rotate-up'
  | 'rotate-down'
  | 'zoom-in'
  | 'zoom-out'
  | 'screenshot';

interface VisualizationControlBarProps {
  fieldsAvailable: string[];
  selectedField: string | null;
  selectedColormap: string;
  currentTimestep: number | null;
  totalTimesteps: number | null;
  disabled?: boolean;
  pendingAction?: VisualizationControlAction | null;
  error?: string | null;
  onFieldChange: (field: string) => void;
  onColormapChange: (colormap: string) => void;
  onTimestepCommit: (timestep: number) => void;
  onCameraAction: (action: Exclude<VisualizationControlAction, 'field' | 'colormap' | 'timestep' | 'screenshot'>) => void;
  onScreenshotDownload: () => void;
}

function getTimestepLimit(totalTimesteps: number | null) {
  return typeof totalTimesteps === 'number' && totalTimesteps > 0
    ? totalTimesteps - 1
    : null;
}

function normalizeTimestepInput(value: string, totalTimesteps: number | null) {
  const trimmed = value.trim();
  if (trimmed === '') return null;
  const parsed = Number(trimmed);
  if (!Number.isInteger(parsed) || parsed < 0) return null;
  const max = getTimestepLimit(totalTimesteps);
  if (max !== null && parsed > max) return null;
  return parsed;
}

export function VisualizationControlBar({
  fieldsAvailable,
  selectedField,
  selectedColormap,
  currentTimestep,
  totalTimesteps,
  disabled = false,
  pendingAction = null,
  error = null,
  onFieldChange,
  onColormapChange,
  onTimestepCommit,
  onCameraAction,
  onScreenshotDownload,
}: VisualizationControlBarProps) {
  const [timestepDraft, setTimestepDraft] = useState('');
  const [timestepError, setTimestepError] = useState<string | null>(null);

  const uniqueFields = useMemo(
    () => Array.from(new Set(fieldsAvailable.map(field => field.trim()).filter(Boolean))),
    [fieldsAvailable],
  );

  const fieldValue = selectedField && uniqueFields.includes(selectedField)
    ? selectedField
    : uniqueFields[0] ?? '';

  useEffect(() => {
    setTimestepDraft(typeof currentTimestep === 'number' ? String(currentTimestep) : '');
    setTimestepError(null);
  }, [currentTimestep]);

  const isDisabled = disabled || pendingAction !== null;
  const timestepMax = getTimestepLimit(totalTimesteps);

  const commitTimestep = () => {
    const parsed = normalizeTimestepInput(timestepDraft, totalTimesteps);
    if (parsed === null) {
      setTimestepError(
        timestepMax === null
          ? '0 이상의 정수 timestep을 입력하세요.'
          : `0부터 ${timestepMax} 사이의 정수 timestep을 입력하세요.`,
      );
      return;
    }
    setTimestepError(null);
    onTimestepCommit(parsed);
  };

  const renderCameraButton = (
    action: Exclude<VisualizationControlAction, 'field' | 'colormap' | 'timestep' | 'screenshot'>,
    title: string,
    icon: React.ReactNode,
  ) => (
    <Button
      type="button"
      variant="outline"
      size="icon"
      className="h-8 w-8"
      disabled={isDisabled}
      onClick={() => onCameraAction(action)}
      title={title}
    >
      {pendingAction === action ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : icon}
    </Button>
  );

  return (
    <div className="space-y-3 border-t bg-muted/10 p-3">
      {(error || timestepError) && (
        <Alert variant="destructive" className="py-2">
          <AlertDescription className="text-xs">{error || timestepError}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(220px,0.8fr)]">
        <div className="space-y-1.5">
          <Label className="text-xs">Field</Label>
          <Select
            value={fieldValue || undefined}
            disabled={isDisabled || uniqueFields.length === 0}
            onValueChange={onFieldChange}
          >
            <SelectTrigger className="h-9">
              <SelectValue placeholder="Field" />
            </SelectTrigger>
            <SelectContent>
              {uniqueFields.map(field => (
                <SelectItem key={field} value={field}>{field}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs">Colormap</Label>
          <Select
            value={selectedColormap}
            disabled={isDisabled}
            onValueChange={onColormapChange}
          >
            <SelectTrigger className="h-9">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {VISUALIZATION_COLORMAPS.map(colormap => (
                <SelectItem key={colormap} value={colormap}>{colormap}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs">
            Timestep{timestepMax !== null ? ` · 0-${timestepMax}` : ''}
          </Label>
          <div className="flex gap-1.5">
            <Input
              value={timestepDraft}
              onChange={(event) => setTimestepDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') commitTimestep();
              }}
              inputMode="numeric"
              className="h-9"
              disabled={isDisabled}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9"
              disabled={isDisabled}
              onClick={commitTimestep}
              title="Timestep 적용"
            >
              {pendingAction === 'timestep' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : '적용'}
            </Button>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="inline-flex items-center gap-1 pr-1 text-xs font-medium text-muted-foreground">
          <Camera className="h-3.5 w-3.5" />
          Camera
        </span>
        {renderCameraButton('camera-reset', '카메라 초기화', <RotateCcw className="h-3.5 w-3.5" />)}
        {renderCameraButton('rotate-left', '카메라 왼쪽 회전', <ArrowLeft className="h-3.5 w-3.5" />)}
        {renderCameraButton('rotate-right', '카메라 오른쪽 회전', <ArrowRight className="h-3.5 w-3.5" />)}
        {renderCameraButton('rotate-up', '카메라 위로 회전', <ArrowUp className="h-3.5 w-3.5" />)}
        {renderCameraButton('rotate-down', '카메라 아래로 회전', <ArrowDown className="h-3.5 w-3.5" />)}
        {renderCameraButton('zoom-in', '확대', <ZoomIn className="h-3.5 w-3.5" />)}
        {renderCameraButton('zoom-out', '축소', <ZoomOut className="h-3.5 w-3.5" />)}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="ml-auto h-8 text-xs max-sm:ml-0"
          disabled={isDisabled}
          onClick={onScreenshotDownload}
          title="PNG 스크린샷 다운로드"
        >
          {pendingAction === 'screenshot' ? (
            <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
          ) : (
            <Download className="mr-1 h-3.5 w-3.5" />
          )}
          PNG
        </Button>
      </div>
    </div>
  );
}
