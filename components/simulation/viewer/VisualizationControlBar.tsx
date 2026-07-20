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
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';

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
  const { t } = useOptionalLanguage();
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
          ? t('simulation2.viewerControl.timestepErrorMin')
          : `${t('simulation2.viewerControl.timestepErrorRangePrefix')} ${timestepMax} ${t('simulation2.viewerControl.timestepErrorRangeSuffix')}`,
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
      {pendingAction === action ? <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" /> : icon}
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
          <Label className="text-xs">{t('simulation2.viewerControl.field')}</Label>
          <Select
            value={fieldValue || undefined}
            disabled={isDisabled || uniqueFields.length === 0}
            onValueChange={onFieldChange}
          >
            <SelectTrigger className="h-9">
              <SelectValue placeholder={t('simulation2.viewerControl.field')} />
            </SelectTrigger>
            <SelectContent>
              {uniqueFields.map(field => (
                <SelectItem key={field} value={field}>{field}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs">{t('simulation2.viewerControl.colormap')}</Label>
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
            {t('simulation2.viewerControl.timestep')}{timestepMax !== null ? ` · 0-${timestepMax}` : ''}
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
              title={t('simulation2.viewerControl.applyTimestep')}
            >
              {pendingAction === 'timestep' ? <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" /> : t('simulation2.viewerControl.apply')}
            </Button>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="inline-flex items-center gap-1 pr-1 text-xs font-medium text-muted-foreground">
          <Camera className="h-3.5 w-3.5" />
          {t('simulation2.viewerControl.camera')}
        </span>
        {renderCameraButton('camera-reset', t('simulation2.viewerControl.cameraReset'), <RotateCcw className="h-3.5 w-3.5" />)}
        {renderCameraButton('rotate-left', t('simulation2.viewerControl.rotateLeft'), <ArrowLeft className="h-3.5 w-3.5" />)}
        {renderCameraButton('rotate-right', t('simulation2.viewerControl.rotateRight'), <ArrowRight className="h-3.5 w-3.5" />)}
        {renderCameraButton('rotate-up', t('simulation2.viewerControl.rotateUp'), <ArrowUp className="h-3.5 w-3.5" />)}
        {renderCameraButton('rotate-down', t('simulation2.viewerControl.rotateDown'), <ArrowDown className="h-3.5 w-3.5" />)}
        {renderCameraButton('zoom-in', t('simulation2.viewerControl.zoomIn'), <ZoomIn className="h-3.5 w-3.5" />)}
        {renderCameraButton('zoom-out', t('simulation2.viewerControl.zoomOut'), <ZoomOut className="h-3.5 w-3.5" />)}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="ml-auto h-8 text-xs max-sm:ml-0"
          disabled={isDisabled}
          onClick={onScreenshotDownload}
          title={t('simulation2.viewerControl.downloadPng')}
        >
          {pendingAction === 'screenshot' ? (
            <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin motion-reduce:animate-none" />
          ) : (
            <Download className="mr-1 h-3.5 w-3.5" />
          )}
          PNG
        </Button>
      </div>
    </div>
  );
}
