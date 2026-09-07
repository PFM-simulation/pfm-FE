'use client';

import { AlertTriangle, Ruler } from 'lucide-react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { cn } from '@/lib/utils';
import {
  VTK_PROFILE_MAX_RESOLUTION,
  VTK_PROFILE_MIN_RESOLUTION,
  VTK_PROFILE_RESOLUTION_PRESETS,
  type VtkProfileResolutionMetrics,
  type VtkProfileSamplingMethod,
  type VtkProfileSamplingPattern,
  validateVtkProfileResolution,
} from './vtkProfileResolution';

interface ProfileResolutionControlProps {
  idPrefix: string;
  draft: string;
  appliedResolution: number;
  samplingPattern: VtkProfileSamplingPattern;
  metrics: VtkProfileResolutionMetrics;
  samplingMethod: VtkProfileSamplingMethod | null;
  renderedModelSampled: boolean;
  onDraftChange: (draft: string) => void;
  onApply: (resolution: number) => void;
  onSamplingPatternChange: (pattern: VtkProfileSamplingPattern) => void;
}

const SAMPLING_PATTERNS: Array<{
  value: VtkProfileSamplingPattern;
  labelKey: string;
  descriptionKey: string;
}> = [
  {
    value: 'sample-uniformly',
    labelKey: 'simulation2.vtk.profilePatternUniform',
    descriptionKey: 'simulation2.vtk.profilePatternUniformDescription',
  },
  {
    value: 'sample-at-cell-boundaries',
    labelKey: 'simulation2.vtk.profilePatternBoundaries',
    descriptionKey: 'simulation2.vtk.profilePatternBoundariesDescription',
  },
  {
    value: 'sample-at-segment-centers',
    labelKey: 'simulation2.vtk.profilePatternCenters',
    descriptionKey: 'simulation2.vtk.profilePatternCentersDescription',
  },
];

function formatProfileMetric(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '-';
  if (value === 0) return '0';
  if (Math.abs(value) >= 10000 || Math.abs(value) < 0.001) return value.toExponential(3);
  return Number(value.toPrecision(5)).toString();
}

function SamplingPatternGlyph({
  pattern,
  selected,
}: {
  pattern: VtkProfileSamplingPattern;
  selected: boolean;
}) {
  if (pattern === 'sample-at-cell-boundaries') {
    return (
      <span className={cn('flex items-center gap-0.5', selected && 'text-primary')} aria-hidden="true">
        <span className="h-1.5 w-1.5 rounded-full bg-current" />
        <span className="h-3 w-px bg-current opacity-50" />
        <span className="flex gap-px"><span className="h-1.5 w-1.5 rounded-full bg-current" /><span className="h-1.5 w-1.5 rounded-full bg-current" /></span>
        <span className="h-3 w-px bg-current opacity-50" />
        <span className="h-1.5 w-1.5 rounded-full bg-current" />
      </span>
    );
  }

  if (pattern === 'sample-at-segment-centers') {
    return (
      <span className={cn('flex items-center gap-1', selected && 'text-primary')} aria-hidden="true">
        <span className="h-3 w-px bg-current opacity-50" />
        <span className="h-1.5 w-1.5 rounded-full bg-current" />
        <span className="h-3 w-px bg-current opacity-50" />
        <span className="h-1.5 w-1.5 rounded-full bg-current" />
        <span className="h-3 w-px bg-current opacity-50" />
      </span>
    );
  }

  return (
    <span className={cn('flex items-center gap-1', selected && 'text-primary')} aria-hidden="true">
      {Array.from({ length: 5 }, (_, index) => (
        <span key={index} className="h-1.5 w-1.5 rounded-full bg-current" />
      ))}
    </span>
  );
}

export function ProfileResolutionControl({
  idPrefix,
  draft,
  appliedResolution,
  samplingPattern,
  metrics,
  samplingMethod,
  renderedModelSampled,
  onDraftChange,
  onApply,
  onSamplingPatternChange,
}: ProfileResolutionControlProps) {
  const { t } = useOptionalLanguage();
  const validation = validateVtkProfileResolution(draft);
  const inputId = `${idPrefix}-profile-resolution`;
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const isUniform = samplingPattern === 'sample-uniformly';
  const hasPendingChange = validation.value !== null && validation.value !== appliedResolution;
  const selectedPattern = SAMPLING_PATTERNS.find(option => option.value === samplingPattern)
    ?? SAMPLING_PATTERNS[0];
  const errorMessage = validation.error === 'required'
    ? t('simulation2.vtk.profileResolutionRequired')
    : validation.error === 'integer'
      ? t('simulation2.vtk.profileResolutionInteger')
      : validation.error === 'range'
        ? t('simulation2.vtk.profileResolutionRange')
        : null;
  const methodLabel = samplingMethod === null
    ? '-'
    : samplingMethod === 'cell-interpolated'
      ? t('simulation2.vtk.profileSamplingInterpolated')
      : samplingMethod === 'containing-cell'
        ? t('simulation2.vtk.profileSamplingContainingCell')
        : t('simulation2.vtk.profileSamplingNearestFallback');

  const applyDraft = () => {
    if (validation.value !== null) onApply(validation.value);
  };

  return (
    <section
      className="space-y-2.5 rounded-[4px] border border-[var(--pfm-border-strong,#cbd5e1)] bg-[var(--pfm-surface-subtle,#f8fafc)] p-2.5 shadow-inner"
      aria-labelledby={`${inputId}-title`}
    >
      <div className="flex items-center justify-between gap-2 border-b border-[var(--pfm-border,#e2e8f0)] pb-2">
        <div id={`${inputId}-title`} className="flex items-center gap-1.5 text-xs font-semibold text-[var(--pfm-text,#132238)]">
          <Ruler className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
          {t('simulation2.vtk.profileSampling')}
        </div>
        <span className="font-mono text-[0.6875rem] text-[var(--pfm-text-muted,#5d6b7c)]">
          {isUniform
            ? `${appliedResolution} ${t('simulation2.vtk.profileResolutionShort')}`
            : t('simulation2.vtk.profileResolutionAuto')}
        </span>
      </div>

      <div className="space-y-1">
        <span className="text-[0.6875rem] text-[var(--pfm-text-muted,#5d6b7c)]">
          {t('simulation2.vtk.profileSamplingPattern')}
        </span>
        <ToggleGroup
          type="single"
          orientation="vertical"
          value={samplingPattern}
          className="flex-col items-stretch gap-1"
          aria-label={t('simulation2.vtk.profileSamplingPattern')}
          onValueChange={value => {
            if (value) onSamplingPatternChange(value as VtkProfileSamplingPattern);
          }}
        >
          {SAMPLING_PATTERNS.map(option => (
            <ToggleGroupItem
              key={option.value}
              value={option.value}
              className={cn(
                'h-8 w-full justify-between rounded-[3px] border border-[var(--pfm-border,#e2e8f0)] bg-[var(--pfm-surface,#fff)] px-2 text-[0.6875rem] font-medium shadow-sm [@media(pointer:coarse)]:h-11',
                'data-[state=on]:border-[var(--pfm-primary,#07539a)] data-[state=on]:bg-[var(--pfm-primary-soft,#e7f1fb)] data-[state=on]:text-[var(--pfm-primary-strong,#053f76)]',
              )}
            >
              <span>{t(option.labelKey)}</span>
              <SamplingPatternGlyph pattern={option.value} selected={samplingPattern === option.value} />
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <p className="text-[0.6875rem] leading-4 text-[var(--pfm-text-muted,#5d6b7c)]">
          {t(selectedPattern.descriptionKey)}
        </p>
      </div>

      {isUniform && (
        <div className="space-y-2 border-t border-[var(--pfm-border,#d9e2ec)] pt-2.5">
          <div className="grid grid-cols-[minmax(0,1fr)_5rem] items-end gap-2">
            <div className="space-y-1">
              <Label htmlFor={inputId} className="text-[0.6875rem] text-[var(--pfm-text-muted,#5d6b7c)]">
                {t('simulation2.vtk.profileResolution')}
              </Label>
              <Input
                id={inputId}
                name="lineResolution"
                type="number"
                min={VTK_PROFILE_MIN_RESOLUTION}
                max={VTK_PROFILE_MAX_RESOLUTION}
                step={1}
                inputMode="numeric"
                className="h-9 font-mono text-xs [@media(pointer:coarse)]:h-11"
                value={draft}
                aria-invalid={!!errorMessage}
                aria-describedby={errorMessage ? `${hintId} ${errorId}` : hintId}
                onChange={event => onDraftChange(event.target.value)}
                onBlur={applyDraft}
                onKeyDown={event => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    applyDraft();
                  }
                }}
              />
            </div>
            <Button
              type="button"
              variant={hasPendingChange ? 'default' : 'outline'}
              size="sm"
              className="h-9 px-2 text-xs [@media(pointer:coarse)]:h-11"
              disabled={validation.value === null || !hasPendingChange}
              onMouseDown={event => event.preventDefault()}
              onClick={applyDraft}
            >
              {t('simulation2.vtk.profileApplyResolution')}
            </Button>
          </div>
          <p id={hintId} className="text-[0.6875rem] leading-4 text-[var(--pfm-text-muted,#5d6b7c)]">
            {t('simulation2.vtk.profileResolutionHint')}
          </p>
          {errorMessage && (
            <p id={errorId} role="alert" className="text-[0.6875rem] leading-4 text-destructive">
              {errorMessage}
            </p>
          )}

          <div className="grid grid-cols-4 gap-1" aria-label={t('simulation2.vtk.profileResolutionPresets')}>
            {VTK_PROFILE_RESOLUTION_PRESETS.map(preset => (
              <Button
                key={preset}
                type="button"
                variant={appliedResolution === preset ? 'secondary' : 'ghost'}
                size="sm"
                className="h-7 px-1 font-mono text-[0.6875rem] [@media(pointer:coarse)]:h-11"
                aria-pressed={appliedResolution === preset}
                onClick={() => {
                  onDraftChange(String(preset));
                  onApply(preset);
                }}
              >
                {preset}
              </Button>
            ))}
          </div>
        </div>
      )}

      <dl className="grid grid-cols-2 gap-x-3 gap-y-1 rounded-[3px] border border-[var(--pfm-border,#e2e8f0)] bg-[var(--pfm-surface,#fff)] p-2 text-[0.6875rem] shadow-inner">
        <dt className="text-[var(--pfm-text-muted,#5d6b7c)]">{t('simulation2.vtk.profileSamplePoints')}</dt>
        <dd className="text-right font-mono">{formatProfileMetric(metrics.sampleCount)}</dd>
        <dt className="text-[var(--pfm-text-muted,#5d6b7c)]">
          {isUniform ? t('simulation2.vtk.profileIntervals') : t('simulation2.vtk.profileCellSegments')}
        </dt>
        <dd className="text-right font-mono">{formatProfileMetric(metrics.intervalCount)}</dd>
        <dt className="text-[var(--pfm-text-muted,#5d6b7c)]">{t('simulation2.vtk.profileTargetSpacing')}</dt>
        <dd className="text-right font-mono">{formatProfileMetric(metrics.targetSpacing)}</dd>
        <dt className="text-[var(--pfm-text-muted,#5d6b7c)]">{t('simulation2.vtk.profileSupportPoints')}</dt>
        <dd className="text-right font-mono">{metrics.uniqueSupportPointCount || '-'}</dd>
        <dt className="text-[var(--pfm-text-muted,#5d6b7c)]">{t('simulation2.vtk.profileSamplingMethod')}</dt>
        <dd className="text-right font-medium">{methodLabel}</dd>
      </dl>

      {samplingMethod !== null && (renderedModelSampled || samplingMethod === 'nearest-point') && (
        <div className="flex gap-1.5 rounded bg-[var(--pfm-status-warning-soft,#fff7e8)] px-2 py-1.5 text-[0.6875rem] leading-4 text-[var(--pfm-status-warning,#a15c07)]">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            {renderedModelSampled
              ? t('simulation2.vtk.profileRenderedSampleWarning')
              : t('simulation2.vtk.profileNearestFallbackWarning')}
          </span>
        </div>
      )}
    </section>
  );
}
