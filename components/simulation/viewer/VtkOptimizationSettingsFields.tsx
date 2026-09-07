'use client';


import { useId } from 'react';


import { useOptionalLanguage } from '@/components/providers/LanguageProvider';

import {
  VTK_CACHE_COMPRESSION_MODES,
  VTK_INDEXED_DB_CACHE_SIZE_OPTIONS_GIB,
  type VtkCacheCompressionMode,
  type VtkCacheRetentionPolicy,
  type VtkCacheStrategy,
  type VtkIndexedDbCacheSizeGiB,
} from './vtkCachePreferences';
import type { VtkRenderingCapabilities } from './vtkRenderingCapabilities';
import {
  VTK_GEOMETRY_DETAIL_OPTIONS,
  VTK_RENDERING_BACKEND_PREFERENCES,
  VTK_RENDER_RESOLUTION_SCALES,
  type VtkGeometryDetail,
  type VtkRenderingBackendPreference,
  type VtkRenderResolutionScale,
} from './vtkRenderingPreferences';

const VTK_CACHE_STRATEGY_OPTIONS: Array<{
  value: VtkCacheStrategy;
  labelKey: string;
}> = [
  { value: 'next-first', labelKey: 'simulation2.settings.cacheStrategyNextFirst' },
  { value: 'previous-first', labelKey: 'simulation2.settings.cacheStrategyPreviousFirst' },
  { value: 'alternating', labelKey: 'simulation2.settings.cacheStrategyAlternating' },
];

const VTK_CACHE_RETENTION_OPTIONS: Array<{
  value: VtkCacheRetentionPolicy;
  labelKey: string;
}> = [
  { value: 'retain-across-results', labelKey: 'simulation2.settings.cacheRetentionKeep' },
  { value: 'clear-on-result-change', labelKey: 'simulation2.settings.cacheRetentionClear' },
];

const VTK_CACHE_COMPRESSION_LABEL_KEYS: Record<VtkCacheCompressionMode, string> = {
  off: 'simulation2.settings.cacheCompressionOff',
  conservative: 'simulation2.settings.cacheCompressionConservative',
  balanced: 'simulation2.settings.cacheCompressionBalanced',
  maximum: 'simulation2.settings.cacheCompressionMaximum',
};

const VTK_RENDERING_BACKEND_LABEL_KEYS: Record<VtkRenderingBackendPreference, string> = {
  auto: 'simulation2.settings.renderBackendAuto',
  webgl: 'simulation2.settings.renderBackendWebGl',
  webgpu: 'simulation2.settings.renderBackendWebGpu',
};

const VTK_GEOMETRY_DETAIL_LABEL_KEYS: Record<VtkGeometryDetail, string> = {
  performance: 'simulation2.settings.geometryDetailPerformance',
  balanced: 'simulation2.settings.geometryDetailBalanced',
  quality: 'simulation2.settings.geometryDetailQuality',
  original: 'simulation2.settings.geometryDetailOriginal',
};

export interface VtkOptimizationSettings {
  cacheCompressionMode: VtkCacheCompressionMode;
  cacheRetentionPolicy: VtkCacheRetentionPolicy;
  cacheStrategy: VtkCacheStrategy;
  geometryDetail: VtkGeometryDetail;
  indexedDbCacheSizeGiB: VtkIndexedDbCacheSizeGiB;
  renderingBackend: VtkRenderingBackendPreference;
  renderResolutionScale: VtkRenderResolutionScale;
}

interface VtkOptimizationSettingsPanelProps {
  renderingCapabilities: VtkRenderingCapabilities;
  settings: VtkOptimizationSettings;
  onCacheCompressionModeChange: (mode: VtkCacheCompressionMode) => void;
  onCacheRetentionPolicyChange: (policy: VtkCacheRetentionPolicy) => void;
  onCacheStrategyChange: (strategy: VtkCacheStrategy) => void;
  onGeometryDetailChange: (detail: VtkGeometryDetail) => void;
  onIndexedDbCacheSizeGiBChange: (sizeGiB: VtkIndexedDbCacheSizeGiB) => void;
  onRenderingBackendChange: (backend: VtkRenderingBackendPreference) => void;
  onRenderResolutionScaleChange: (scale: VtkRenderResolutionScale) => void;
}

interface OptimizationSelectOption {
  disabled?: boolean;
  label: string;
  value: string;
}

function OptimizationSelectField({
  id,
  hint,
  label,
  options,
  value,
  onChange,
}: {
  id: string;
  hint: string;
  label: string;
  options: OptimizationSelectOption[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="text-sm font-medium text-[var(--pfm-text,#132238)]" htmlFor={id}>
          {label}
        </label>
        <select
          id={id}
          value={value}
          className="h-9 w-44 min-w-0 rounded-[var(--pfm-radius-control,8px)] border border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] px-2 text-sm text-[var(--pfm-text,#132238)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--pfm-primary,#07539a)] focus-visible:ring-offset-1 max-sm:w-40"
          onChange={event => onChange(event.target.value)}
        >
          {options.map(option => (
            <option key={option.value} value={option.value} disabled={option.disabled}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
      <p className="text-sm leading-4 text-[var(--pfm-text-muted,#5d6b7c)]">
        {hint}
      </p>
    </div>
  );
}

export function VtkOptimizationSettingsFields({
  renderingCapabilities,
  settings,
  onCacheCompressionModeChange,
  onCacheRetentionPolicyChange,
  onCacheStrategyChange,
  onGeometryDetailChange,
  onIndexedDbCacheSizeGiBChange,
  onRenderingBackendChange,
  onRenderResolutionScaleChange,
}: VtkOptimizationSettingsPanelProps) {
  const { t } = useOptionalLanguage();
  const idPrefix = useId();
  const backendOptions = VTK_RENDERING_BACKEND_PREFERENCES.map(backend => ({
    value: backend,
    label: t(VTK_RENDERING_BACKEND_LABEL_KEYS[backend]),
    disabled: renderingCapabilities.status === 'checking'
      ? backend !== 'auto'
      : backend === 'webgpu'
        ? !renderingCapabilities.webgpu
        : backend === 'webgl'
          ? !renderingCapabilities.webgl
          : !renderingCapabilities.webgl && !renderingCapabilities.webgpu,
  }));
  const capabilityHint = renderingCapabilities.status === 'checking'
    ? t('simulation2.settings.renderCapabilityChecking')
    : renderingCapabilities.webgpu
      ? t('simulation2.settings.renderCapabilityWebGpuAvailable')
      : t('simulation2.settings.renderCapabilityWebGpuUnavailable');
  return (
            <div className="space-y-5 p-4">
              <section className="space-y-3" aria-labelledby={`${idPrefix}-rendering-title`}>
                <h3 id={`${idPrefix}-rendering-title`} className="text-sm font-semibold uppercase tracking-wide text-[var(--pfm-text-muted,#5d6b7c)]">
                  {t('simulation2.settings.renderingTitle')}
                </h3>
                <OptimizationSelectField
                  id={`${idPrefix}-rendering-backend`}
                  label={t('simulation2.settings.renderBackendLabel')}
                  hint={capabilityHint}
                  value={settings.renderingBackend}
                  options={backendOptions}
                  onChange={value => onRenderingBackendChange(value as VtkRenderingBackendPreference)}
                />
                <OptimizationSelectField
                  id={`${idPrefix}-geometry-detail`}
                  label={t('simulation2.settings.geometryDetailLabel')}
                  hint={t('simulation2.settings.geometryDetailHint')}
                  value={settings.geometryDetail}
                  options={VTK_GEOMETRY_DETAIL_OPTIONS.map(detail => ({
                    value: detail,
                    label: t(VTK_GEOMETRY_DETAIL_LABEL_KEYS[detail]),
                  }))}
                  onChange={value => onGeometryDetailChange(value as VtkGeometryDetail)}
                />
                <OptimizationSelectField
                  id={`${idPrefix}-render-resolution`}
                  label={t('simulation2.settings.renderResolutionLabel')}
                  hint={t('simulation2.settings.renderResolutionHint')}
                  value={String(settings.renderResolutionScale)}
                  options={VTK_RENDER_RESOLUTION_SCALES.map(scale => ({
                    value: String(scale),
                    label: `${Math.round(scale * 100)}%`,
                  }))}
                  onChange={value => onRenderResolutionScaleChange(
                    Number(value) as VtkRenderResolutionScale,
                  )}
                />
              </section>

              <section className="space-y-3 border-t border-[var(--pfm-border-strong,#cbd5e1)] pt-4" aria-labelledby={`${idPrefix}-cache-title`}>
                <h3 id={`${idPrefix}-cache-title`} className="text-sm font-semibold uppercase tracking-wide text-[var(--pfm-text-muted,#5d6b7c)]">
                  {t('simulation2.settings.cacheTitle')}
                </h3>
                <OptimizationSelectField
                  id={`${idPrefix}-cache-strategy`}
                  label={t('simulation2.settings.cacheStrategyLabel')}
                  hint={t('simulation2.settings.cacheStrategyHint')}
                  value={settings.cacheStrategy}
                  options={VTK_CACHE_STRATEGY_OPTIONS.map(option => ({
                    value: option.value,
                    label: t(option.labelKey),
                  }))}
                  onChange={value => onCacheStrategyChange(value as VtkCacheStrategy)}
                />
                <OptimizationSelectField
                  id={`${idPrefix}-cache-retention`}
                  label={t('simulation2.settings.cacheRetentionLabel')}
                  hint={t('simulation2.settings.cacheRetentionHint')}
                  value={settings.cacheRetentionPolicy}
                  options={VTK_CACHE_RETENTION_OPTIONS.map(option => ({
                    value: option.value,
                    label: t(option.labelKey),
                  }))}
                  onChange={value => onCacheRetentionPolicyChange(
                    value as VtkCacheRetentionPolicy,
                  )}
                />
                <OptimizationSelectField
                  id={`${idPrefix}-cache-compression`}
                  label={t('simulation2.settings.cacheCompressionLabel')}
                  hint={t('simulation2.settings.cacheCompressionHint')}
                  value={settings.cacheCompressionMode}
                  options={VTK_CACHE_COMPRESSION_MODES.map(mode => ({
                    value: mode,
                    label: t(VTK_CACHE_COMPRESSION_LABEL_KEYS[mode]),
                  }))}
                  onChange={value => onCacheCompressionModeChange(
                    value as VtkCacheCompressionMode,
                  )}
                />
                <OptimizationSelectField
                  id={`${idPrefix}-indexed-db-cache-size`}
                  label={t('simulation2.settings.cacheSizeLabel')}
                  hint={t('simulation2.settings.cacheApplyHint')}
                  value={String(settings.indexedDbCacheSizeGiB)}
                  options={VTK_INDEXED_DB_CACHE_SIZE_OPTIONS_GIB.map(sizeGiB => ({
                    value: String(sizeGiB),
                    label: `${sizeGiB} GiB`,
                  }))}
                  onChange={value => onIndexedDbCacheSizeGiBChange(
                    Number(value) as VtkIndexedDbCacheSizeGiB,
                  )}
                />
              </section>
            </div>
  );
}
