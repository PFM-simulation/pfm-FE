'use client';

import { Settings, X } from 'lucide-react';
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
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

const VIEWPORT_GAP = 12;
const PANEL_GAP = 6;
const PANEL_MAX_WIDTH = 384;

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

interface PanelPosition {
  left: number;
  maxHeight: number;
  top: number;
  width: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max));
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
      <div className="flex items-center justify-between gap-3">
        <label className="text-xs font-medium text-[var(--pfm-text,#132238)]" htmlFor={id}>
          {label}
        </label>
        <select
          id={id}
          value={value}
          className="h-9 w-44 min-w-0 rounded-[var(--pfm-radius-control,8px)] border border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] px-2 text-xs text-[var(--pfm-text,#132238)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--pfm-primary,#07539a)] focus-visible:ring-offset-1 max-sm:w-40"
          onChange={event => onChange(event.target.value)}
        >
          {options.map(option => (
            <option key={option.value} value={option.value} disabled={option.disabled}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
      <p className="text-[11px] leading-4 text-[var(--pfm-text-muted,#5d6b7c)]">
        {hint}
      </p>
    </div>
  );
}

/** Exposes browser-local VTK performance and cache controls from toolbar row one. */
export function VtkOptimizationSettingsPanel({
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
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLElement | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [panelPosition, setPanelPosition] = useState<PanelPosition | null>(null);

  useLayoutEffect(() => {
    if (!isOpen || !triggerRef.current) {
      setPanelPosition(null);
      return undefined;
    }

    const syncPosition = () => {
      const triggerBounds = triggerRef.current?.getBoundingClientRect();
      if (!triggerBounds) return;

      const width = Math.min(PANEL_MAX_WIDTH, window.innerWidth - VIEWPORT_GAP * 2);
      const top = triggerBounds.bottom + PANEL_GAP;
      setPanelPosition({
        left: clamp(triggerBounds.left, VIEWPORT_GAP, window.innerWidth - width - VIEWPORT_GAP),
        maxHeight: Math.max(160, window.innerHeight - top - VIEWPORT_GAP),
        top,
        width,
      });
    };

    syncPosition();
    window.addEventListener('resize', syncPosition);
    window.visualViewport?.addEventListener('resize', syncPosition);
    document.addEventListener('scroll', syncPosition, true);
    document.addEventListener('fullscreenchange', syncPosition);

    return () => {
      window.removeEventListener('resize', syncPosition);
      window.visualViewport?.removeEventListener('resize', syncPosition);
      document.removeEventListener('scroll', syncPosition, true);
      document.removeEventListener('fullscreenchange', syncPosition);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;

    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (!(event.target instanceof Node)) return;
      if (triggerRef.current?.contains(event.target) || panelRef.current?.contains(event.target)) return;
      setIsOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      setIsOpen(false);
      triggerRef.current?.focus();
    };

    document.addEventListener('pointerdown', closeOnOutsidePointer);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePointer);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [isOpen]);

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
  const panelId = `${idPrefix}-vtk-optimization-panel`;

  return (
    <>
      <Button
        ref={triggerRef}
        type="button"
        variant={isOpen ? 'secondary' : 'outline'}
        size="sm"
        className="h-9 shrink-0 gap-1.5 rounded-[var(--pfm-radius-control,8px)] px-2.5 text-xs max-md:w-9 max-md:px-0 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:max-md:w-11"
        title={t('simulation2.vtk.optimizationSettings')}
        aria-label={t('simulation2.vtk.optimizationSettings')}
        aria-controls={panelId}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        data-vtk-optimization-settings-trigger="true"
        onClick={() => setIsOpen(open => !open)}
      >
        <Settings className="h-4 w-4" aria-hidden="true" />
        <span className="max-md:sr-only">{t('simulation2.vtk.optimizationSettingsShort')}</span>
      </Button>

      {isOpen && panelPosition && typeof document !== 'undefined'
        ? createPortal(
          <section
            ref={panelRef}
            id={panelId}
            role="dialog"
            aria-label={t('simulation2.vtk.optimizationSettings')}
            className="fixed z-[90] overflow-y-auto overscroll-contain rounded-[var(--pfm-radius-panel,12px)] border border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] text-[var(--pfm-text,#132238)] shadow-[0_20px_56px_rgba(15,35,58,0.26)]"
            style={panelPosition}
          >
            <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] px-4 py-3">
              <div className="min-w-0">
                <h2 className="text-sm font-semibold">
                  {t('simulation2.vtk.optimizationSettings')}
                </h2>
                <p className="mt-0.5 text-[11px] leading-4 text-[var(--pfm-text-muted,#5d6b7c)]">
                  {t('simulation2.vtk.optimizationSettingsDescription')}
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8 shrink-0"
                aria-label={t('simulation2.close')}
                onClick={() => {
                  setIsOpen(false);
                  triggerRef.current?.focus();
                }}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>

            <div className="space-y-5 p-4">
              <section className="space-y-3" aria-labelledby={`${idPrefix}-rendering-title`}>
                <h3 id={`${idPrefix}-rendering-title`} className="text-xs font-semibold uppercase tracking-wide text-[var(--pfm-text-muted,#5d6b7c)]">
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
                <h3 id={`${idPrefix}-cache-title`} className="text-xs font-semibold uppercase tracking-wide text-[var(--pfm-text-muted,#5d6b7c)]">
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
          </section>,
          document.fullscreenElement ?? document.body,
        )
        : null}
    </>
  );
}
