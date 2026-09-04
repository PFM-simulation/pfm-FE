'use client';

import { useState } from 'react';
import { Settings } from 'lucide-react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import {
  VTK_CACHE_COMPRESSION_MODES,
  VTK_INDEXED_DB_CACHE_SIZE_OPTIONS_GIB,
  type VtkCacheCompressionMode,
  type VtkIndexedDbCacheSizeGiB,
  type VtkCacheRetentionPolicy,
  type VtkCacheStrategy,
} from '@/components/simulation/viewer/vtkCachePreferences';
import type { VtkRenderingCapabilities } from '@/components/simulation/viewer/vtkRenderingCapabilities';
import {
  VTK_GEOMETRY_DETAIL_OPTIONS,
  VTK_RENDERING_BACKEND_PREFERENCES,
  VTK_RENDER_RESOLUTION_SCALES,
  type VtkGeometryDetail,
  type VtkRenderingBackendPreference,
  type VtkRenderResolutionScale,
} from '@/components/simulation/viewer/vtkRenderingPreferences';
import type { WorkbenchTab } from './types';
import {
  WORKBENCH_SHORTCUT_KEYS,
  type WorkbenchSettings,
  type WorkbenchShortcutKey,
} from './workbenchSettingsStorage';

const SHORTCUT_ACTIONS: Array<{ action: WorkbenchTab; labelKey: string }> = [
  { action: 'chat', labelKey: 'simulation2.tabs.chat' },
  { action: 'parameters', labelKey: 'simulation2.tabs.parameters' },
  { action: 'results', labelKey: 'simulation2.tabs.run' },
  { action: 'nodeMonitoring', labelKey: 'simulation2.tabs.nodes' },
];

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

interface WorkbenchSettingsDialogProps {
  presentation?: 'dialog' | 'page';
  renderingCapabilities: VtkRenderingCapabilities;
  settings: WorkbenchSettings;
  onKeyboardShortcutsEnabledChange: (enabled: boolean) => void;
  onShortcutBindingChange: (action: WorkbenchTab, shortcutKey: WorkbenchShortcutKey | null) => void;
  onVtkCacheCompressionModeChange: (mode: VtkCacheCompressionMode) => void;
  onVtkCacheRetentionPolicyChange: (policy: VtkCacheRetentionPolicy) => void;
  onVtkCacheStrategyChange: (strategy: VtkCacheStrategy) => void;
  onVtkGeometryDetailChange: (detail: VtkGeometryDetail) => void;
  onVtkIndexedDbCacheSizeGiBChange: (sizeGiB: VtkIndexedDbCacheSizeGiB) => void;
  onVtkRenderingBackendChange: (backend: VtkRenderingBackendPreference) => void;
  onVtkRenderResolutionScaleChange: (scale: VtkRenderResolutionScale) => void;
}

export function WorkbenchSettingsDialog({
  presentation = 'dialog',
  renderingCapabilities,
  settings,
  onKeyboardShortcutsEnabledChange,
  onShortcutBindingChange,
  onVtkCacheCompressionModeChange,
  onVtkCacheRetentionPolicyChange,
  onVtkCacheStrategyChange,
  onVtkGeometryDetailChange,
  onVtkIndexedDbCacheSizeGiBChange,
  onVtkRenderingBackendChange,
  onVtkRenderResolutionScaleChange,
}: WorkbenchSettingsDialogProps) {
  const { language, setLanguage, t } = useOptionalLanguage();
  const [open, setOpen] = useState(false);

  const settingsSurface = (
    <>
      {presentation === 'dialog' ? (
        <DialogHeader className="border-b border-[var(--pfm-border,#d9e2ec)] px-6 pb-4 pt-6 pr-12">
          <DialogTitle>{t('simulation2.settings.title')}</DialogTitle>
          <DialogDescription>{t('simulation2.settings.description')}</DialogDescription>
        </DialogHeader>
      ) : (
        <header className="shrink-0 border-b border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] px-4 py-4">
          <h1 className="text-base font-semibold text-[var(--pfm-text,#132238)]">
            {t('simulation2.settings.title')}
          </h1>
          <p className="mt-1 text-xs leading-5 text-[var(--pfm-text-muted,#5d6b7c)]">
            {t('simulation2.settings.description')}
          </p>
        </header>
      )}

        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5">
          <section className="space-y-3" aria-labelledby="workbench-language-title">
            <div className="space-y-1">
              <h3 id="workbench-language-title" className="text-sm font-semibold text-[var(--pfm-text,#132238)]">
                {t('simulation2.settings.languageTitle')}
              </h3>
              <p className="text-xs leading-5 text-[var(--pfm-text-muted,#5d6b7c)]">
                {t('simulation2.settings.languageDescription')}
              </p>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <label className="text-sm text-[var(--pfm-text,#132238)]" htmlFor="workbench-language">
                {t('simulation2.settings.languageLabel')}
              </label>
              <Select
                value={language}
                onValueChange={value => {
                  if (value === 'en' || value === 'ko') setLanguage(value);
                }}
              >
                <SelectTrigger
                  id="workbench-language"
                  className="h-9 w-full border-[var(--pfm-border,#d9e2ec)] text-xs sm:w-48"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ko">{t('simulation2.settings.languageKorean')}</SelectItem>
                  <SelectItem value="en">{t('simulation2.settings.languageEnglish')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </section>

          <section className="space-y-3 border-t border-[var(--pfm-border-strong,#cbd5e1)] pt-5" aria-labelledby="workbench-shortcuts-title">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0 space-y-1">
                <h3 id="workbench-shortcuts-title" className="text-sm font-semibold text-[var(--pfm-text,#132238)]">
                  {t('simulation2.settings.shortcutsTitle')}
                </h3>
                <p className="text-xs leading-5 text-[var(--pfm-text-muted,#5d6b7c)]">
                  {t('simulation2.settings.shortcutsDescription')}
                </p>
              </div>
              <Switch
                checked={settings.keyboardShortcutsEnabled}
                onCheckedChange={onKeyboardShortcutsEnabledChange}
                aria-label={t('simulation2.settings.shortcutsEnabled')}
              />
            </div>

            <div
              className="divide-y divide-[var(--pfm-border,#d9e2ec)] border-y border-[var(--pfm-border,#d9e2ec)]"
              aria-disabled={!settings.keyboardShortcutsEnabled}
            >
              {SHORTCUT_ACTIONS.map(({ action, labelKey }) => {
                const selectedKey = settings.shortcutBindings[action];

                return (
                  <div key={action} className="flex min-h-12 items-center justify-between gap-4 py-2">
                    <span className="min-w-0 truncate text-sm text-[var(--pfm-text,#132238)]">
                      {t(labelKey)}
                    </span>
                    <div className="flex shrink-0 items-center gap-2">
                      <kbd className="rounded border border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface-inset,#eef3f8)] px-2 py-1 text-xs font-medium text-[var(--pfm-text-muted,#5d6b7c)]">
                        Alt +
                      </kbd>
                      <Select
                        value={selectedKey ?? 'none'}
                        disabled={!settings.keyboardShortcutsEnabled}
                        onValueChange={value => onShortcutBindingChange(
                          action,
                          value === 'none' ? null : value as WorkbenchShortcutKey,
                        )}
                      >
                        <SelectTrigger
                          className="h-9 w-24 border-[var(--pfm-border,#d9e2ec)] text-xs"
                          aria-label={`${t(labelKey)} ${t('simulation2.settings.shortcutKey')}`}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">{t('simulation2.settings.shortcutNone')}</SelectItem>
                          {WORKBENCH_SHORTCUT_KEYS.map(shortcutKey => (
                            <SelectItem key={shortcutKey} value={shortcutKey}>
                              {shortcutKey}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="space-y-3 border-t border-[var(--pfm-border-strong,#cbd5e1)] pt-5" aria-labelledby="vtk-rendering-settings-title">
            <div className="space-y-1">
              <h3 id="vtk-rendering-settings-title" className="text-sm font-semibold text-[var(--pfm-text,#132238)]">
                {t('simulation2.settings.renderingTitle')}
              </h3>
              <p className="text-xs leading-5 text-[var(--pfm-text-muted,#5d6b7c)]">
                {t('simulation2.settings.renderingDescription')}
              </p>
            </div>

            <div className="flex items-center justify-between gap-4">
              <label className="text-sm text-[var(--pfm-text,#132238)]" htmlFor="vtk-rendering-backend">
                {t('simulation2.settings.renderBackendLabel')}
              </label>
              <Select
                value={settings.vtkRenderingBackend}
                onValueChange={value => onVtkRenderingBackendChange(
                  value as VtkRenderingBackendPreference,
                )}
              >
                <SelectTrigger id="vtk-rendering-backend" className="h-9 w-48 border-[var(--pfm-border,#d9e2ec)] text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {VTK_RENDERING_BACKEND_PREFERENCES.map(backend => {
                    const isDisabled = renderingCapabilities.status === 'checking'
                      ? backend !== 'auto'
                      : backend === 'webgpu'
                        ? !renderingCapabilities.webgpu
                        : backend === 'webgl'
                          ? !renderingCapabilities.webgl
                          : !renderingCapabilities.webgl && !renderingCapabilities.webgpu;

                    return (
                      <SelectItem key={backend} value={backend} disabled={isDisabled}>
                        {t(VTK_RENDERING_BACKEND_LABEL_KEYS[backend])}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>
            <p className="text-xs leading-5 text-[var(--pfm-text-muted,#5d6b7c)]">
              {renderingCapabilities.status === 'checking'
                ? t('simulation2.settings.renderCapabilityChecking')
                : renderingCapabilities.webgpu
                  ? t('simulation2.settings.renderCapabilityWebGpuAvailable')
                  : t('simulation2.settings.renderCapabilityWebGpuUnavailable')}
            </p>

            <div className="flex items-center justify-between gap-4">
              <label className="text-sm text-[var(--pfm-text,#132238)]" htmlFor="vtk-geometry-detail">
                {t('simulation2.settings.geometryDetailLabel')}
              </label>
              <Select
                value={settings.vtkGeometryDetail}
                onValueChange={value => onVtkGeometryDetailChange(value as VtkGeometryDetail)}
              >
                <SelectTrigger id="vtk-geometry-detail" className="h-9 w-48 border-[var(--pfm-border,#d9e2ec)] text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {VTK_GEOMETRY_DETAIL_OPTIONS.map(detail => (
                    <SelectItem key={detail} value={detail}>
                      {t(VTK_GEOMETRY_DETAIL_LABEL_KEYS[detail])}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <p className="text-xs leading-5 text-[var(--pfm-text-muted,#5d6b7c)]">
              {t('simulation2.settings.geometryDetailHint')}
            </p>

            <div className="flex items-center justify-between gap-4">
              <label className="text-sm text-[var(--pfm-text,#132238)]" htmlFor="vtk-render-resolution">
                {t('simulation2.settings.renderResolutionLabel')}
              </label>
              <Select
                value={String(settings.vtkRenderResolutionScale)}
                onValueChange={value => onVtkRenderResolutionScaleChange(
                  Number(value) as VtkRenderResolutionScale,
                )}
              >
                <SelectTrigger id="vtk-render-resolution" className="h-9 w-32 border-[var(--pfm-border,#d9e2ec)] text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {VTK_RENDER_RESOLUTION_SCALES.map(scale => (
                    <SelectItem key={scale} value={String(scale)}>
                      {Math.round(scale * 100)}%
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <p className="text-xs leading-5 text-[var(--pfm-text-muted,#5d6b7c)]">
              {t('simulation2.settings.renderResolutionHint')}
            </p>
          </section>

          <section className="space-y-3 border-t border-[var(--pfm-border-strong,#cbd5e1)] pt-5" aria-labelledby="vtk-cache-settings-title">
            <div className="space-y-1">
              <h3 id="vtk-cache-settings-title" className="text-sm font-semibold text-[var(--pfm-text,#132238)]">
                {t('simulation2.settings.cacheTitle')}
              </h3>
              <p className="text-xs leading-5 text-[var(--pfm-text-muted,#5d6b7c)]">
                {t('simulation2.settings.cacheDescription')}
              </p>
            </div>
            <div className="flex items-center justify-between gap-4">
              <label className="text-sm text-[var(--pfm-text,#132238)]" htmlFor="vtk-cache-strategy">
                {t('simulation2.settings.cacheStrategyLabel')}
              </label>
              <Select
                value={settings.vtkCacheStrategy}
                onValueChange={value => onVtkCacheStrategyChange(value as VtkCacheStrategy)}
              >
                <SelectTrigger id="vtk-cache-strategy" className="h-9 w-48 border-[var(--pfm-border,#d9e2ec)] text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {VTK_CACHE_STRATEGY_OPTIONS.map(option => (
                    <SelectItem key={option.value} value={option.value}>
                      {t(option.labelKey)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <p className="text-xs leading-5 text-[var(--pfm-text-muted,#5d6b7c)]">
              {t('simulation2.settings.cacheStrategyHint')}
            </p>
            <div className="flex items-center justify-between gap-4">
              <label className="text-sm text-[var(--pfm-text,#132238)]" htmlFor="vtk-cache-retention">
                {t('simulation2.settings.cacheRetentionLabel')}
              </label>
              <Select
                value={settings.vtkCacheRetentionPolicy}
                onValueChange={value => onVtkCacheRetentionPolicyChange(
                  value as VtkCacheRetentionPolicy,
                )}
              >
                <SelectTrigger id="vtk-cache-retention" className="h-9 w-48 border-[var(--pfm-border,#d9e2ec)] text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {VTK_CACHE_RETENTION_OPTIONS.map(option => (
                    <SelectItem key={option.value} value={option.value}>
                      {t(option.labelKey)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <p className="text-xs leading-5 text-[var(--pfm-text-muted,#5d6b7c)]">
              {t('simulation2.settings.cacheRetentionHint')}
            </p>
            <div className="flex items-center justify-between gap-4">
              <label className="text-sm text-[var(--pfm-text,#132238)]" htmlFor="vtk-cache-compression">
                {t('simulation2.settings.cacheCompressionLabel')}
              </label>
              <Select
                value={settings.vtkCacheCompressionMode}
                onValueChange={value => onVtkCacheCompressionModeChange(
                  value as VtkCacheCompressionMode,
                )}
              >
                <SelectTrigger id="vtk-cache-compression" className="h-9 w-48 border-[var(--pfm-border,#d9e2ec)] text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {VTK_CACHE_COMPRESSION_MODES.map(mode => (
                    <SelectItem key={mode} value={mode}>
                      {t(VTK_CACHE_COMPRESSION_LABEL_KEYS[mode])}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <p className="text-xs leading-5 text-[var(--pfm-text-muted,#5d6b7c)]">
              {t('simulation2.settings.cacheCompressionHint')}
            </p>
            <div className="flex items-center justify-between gap-4">
              <label className="text-sm text-[var(--pfm-text,#132238)]" htmlFor="vtk-indexed-db-cache-size">
                {t('simulation2.settings.cacheSizeLabel')}
              </label>
              <Select
                value={String(settings.vtkIndexedDbCacheSizeGiB)}
                onValueChange={value => onVtkIndexedDbCacheSizeGiBChange(
                  Number(value) as VtkIndexedDbCacheSizeGiB,
                )}
              >
                <SelectTrigger id="vtk-indexed-db-cache-size" className="h-9 w-32 border-[var(--pfm-border,#d9e2ec)] text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {VTK_INDEXED_DB_CACHE_SIZE_OPTIONS_GIB.map(sizeGiB => (
                    <SelectItem key={sizeGiB} value={String(sizeGiB)}>
                      {sizeGiB} GiB
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <p className="text-xs leading-5 text-[var(--pfm-text-muted,#5d6b7c)]">
              {t('simulation2.settings.cacheApplyHint')}
            </p>
          </section>
        </div>

        {presentation === 'dialog' && (
          <DialogFooter className="border-t border-[var(--pfm-border,#d9e2ec)] px-6 py-4">
            <DialogClose asChild>
              <Button type="button" variant="outline">
                {t('simulation2.settings.close')}
              </Button>
            </DialogClose>
          </DialogFooter>
        )}
    </>
  );

  if (presentation === 'page') {
    return (
      <section className="flex h-full min-h-0 flex-col overflow-hidden bg-[var(--pfm-surface,#fff)]">
        {settingsSurface}
      </section>
    );
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-9 w-9 shrink-0 rounded-[var(--pfm-radius-control,8px)] text-[var(--pfm-text-muted,#5d6b7c)] hover:bg-[var(--pfm-primary-soft,#e7f1fb)] hover:text-primary [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
          title={t('simulation2.settings.open')}
          aria-label={t('simulation2.settings.open')}
        >
          <Settings className="h-4 w-4" />
        </Button>
      </DialogTrigger>

      <DialogContent className="grid h-[min(760px,calc(100dvh-32px))] w-[calc(100vw-32px)] grid-rows-[auto_minmax(0,1fr)_auto] gap-0 overflow-hidden border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] p-0 sm:max-w-xl">
        {settingsSurface}
      </DialogContent>
    </Dialog>
  );
}

export function WorkbenchSettingsPage(props: Omit<WorkbenchSettingsDialogProps, 'presentation'>) {
  return <WorkbenchSettingsDialog {...props} presentation="page" />;
}
