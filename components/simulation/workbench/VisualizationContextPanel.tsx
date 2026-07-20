'use client';

import { useId } from 'react';
import {
  Columns2,
  Eye,
  EyeOff,
  FolderSearch,
  Grid2X2,
  HardDriveDownload,
  Loader2,
  Minus,
  Plus,
  SlidersHorizontal,
  Square,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { CustomFieldSelector } from '@/components/simulation/viewer/CustomFieldSelector';
import {
  VISUALIZATION_SPLIT_MODE_OPTIONS,
  type VisualizationSplitCapabilities,
  type VisualizationSplitMode,
} from '@/components/simulation/viewer/visualizationSplitLayout';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';

const SPLIT_MODE_ICONS = {
  single: Square,
  'split-2': Columns2,
  'split-4': Grid2X2,
} satisfies Record<VisualizationSplitMode, typeof Square>;

interface VisualizationContextPanelProps {
  resultId: string | null;
  selectedField: string | null;
  fieldsAvailable: string[];
  currentTimestep: number;
  totalTimesteps: number;
  visualizationStatus: string | null;
  canOpenVisualization: boolean;
  canCloseVisualization: boolean;
  openVisualizationTitle: string;
  isOpeningVisualization: boolean;
  isClosingVisualization: boolean;
  splitMode: VisualizationSplitMode;
  splitCapabilities: VisualizationSplitCapabilities;
  selectedPaneLabel: string;
  cachePreviousSteps: number;
  cacheNextSteps: number;
  cacheMaxStepsPerDirection: number;
  onFieldChange: (field: string | null) => void;
  onOpenVisualization: () => void | Promise<void>;
  onCloseVisualization: () => void | Promise<void>;
  onSplitModeChange: (mode: VisualizationSplitMode) => void;
  onCachePreviousStepsChange: (steps: number) => void;
  onCacheNextStepsChange: (steps: number) => void;
  onShowResultExplorerTab: () => void;
  onToolsPortalElementChange: (element: HTMLDivElement | null) => void;
}

function CacheStepControl({
  label,
  value,
  max,
  onChange,
}: {
  label: string;
  value: number;
  max: number;
  onChange: (value: number) => void;
}) {
  const { t } = useOptionalLanguage();
  const decreaseLabel = `${t('simulation2.context.cacheDecrease')} ${label}`;
  const increaseLabel = `${t('simulation2.context.cacheIncrease')} ${label}`;

  return (
    <div className="flex min-h-9 items-center justify-between gap-3">
      <span className="min-w-0 text-xs text-[var(--pfm-text-muted,#64748b)]">{label}</span>
      <div className="grid shrink-0 grid-cols-[2.25rem_2.5rem_2.25rem] items-center overflow-hidden rounded-[var(--pfm-radius-control,0.5rem)] border border-[var(--pfm-border,#e2e8f0)] bg-[var(--pfm-surface,#fff)] [@media(pointer:coarse)]:grid-cols-[2.75rem_2.75rem_2.75rem]">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-9 w-9 rounded-none border-r border-[var(--pfm-border,#e2e8f0)] [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
          disabled={value <= 0}
          title={decreaseLabel}
          aria-label={decreaseLabel}
          onClick={() => onChange(value - 1)}
        >
          <Minus className="h-3.5 w-3.5" />
        </Button>
        <output
          className="text-center font-mono text-xs font-semibold tabular-nums"
          aria-label={`${label}: ${value}`}
        >
          {value}
        </output>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-9 w-9 rounded-none border-l border-[var(--pfm-border,#e2e8f0)] [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
          disabled={value >= max}
          title={increaseLabel}
          aria-label={increaseLabel}
          onClick={() => onChange(value + 1)}
        >
          <Plus className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}

export function VisualizationContextPanel({
  resultId,
  selectedField,
  fieldsAvailable,
  currentTimestep,
  totalTimesteps,
  visualizationStatus,
  canOpenVisualization,
  canCloseVisualization,
  openVisualizationTitle,
  isOpeningVisualization,
  isClosingVisualization,
  splitMode,
  splitCapabilities,
  selectedPaneLabel,
  cachePreviousSteps,
  cacheNextSteps,
  cacheMaxStepsPerDirection,
  onFieldChange,
  onOpenVisualization,
  onCloseVisualization,
  onSplitModeChange,
  onCachePreviousStepsChange,
  onCacheNextStepsChange,
  onShowResultExplorerTab,
  onToolsPortalElementChange,
}: VisualizationContextPanelProps) {
  const { t } = useOptionalLanguage();
  const splitCapabilityHintId = useId();
  const hasUnavailableSplitMode = !splitCapabilities['split-2'] || !splitCapabilities['split-4'];

  return (
    <div className="flex h-full min-h-0 flex-col overflow-auto bg-[var(--pfm-surface,#fff)] text-[var(--pfm-text,#0f172a)]">
      <div className="border-b border-[var(--pfm-border,#e2e8f0)] px-4 py-3">
        <h2 className="text-base font-semibold tracking-tight">{t('simulation2.tabs.visualization')}</h2>
        <p className="mt-0.5 truncate font-mono text-xs text-[var(--pfm-text-muted,#64748b)]" title={resultId ?? '-'}>
          {resultId ?? '-'}
        </p>
      </div>

      <div className="space-y-4 p-4">
        <section className="rounded-[var(--pfm-radius-panel,0.75rem)] bg-[var(--pfm-surface-subtle,#f8fafc)] p-3 text-xs" aria-label={t('simulation2.tabs.visualization')}>
          <div className="flex min-h-7 items-center justify-between gap-3">
            <span className="text-[var(--pfm-text-muted,#64748b)]">{t('simulation2.context.status')}</span>
            <span className="min-w-0 truncate rounded-full bg-[var(--pfm-primary-soft,#eff6ff)] px-2 py-1 text-right font-medium text-[var(--pfm-primary,#1d4ed8)]">
              {visualizationStatus ?? '-'}
            </span>
          </div>
          <div className="flex min-h-7 items-center justify-between gap-3">
            <span className="text-[var(--pfm-text-muted,#64748b)]">{t('simulation2.visualization.timestep')}</span>
            <span className="font-mono">
              {currentTimestep || 0} / {totalTimesteps || '-'}
            </span>
          </div>
        </section>

        <section className="space-y-2" aria-label={t('simulation2.context.field')}>
          <p className="text-xs font-medium text-[var(--pfm-text-muted,#64748b)]">{t('simulation2.context.field')}</p>
          {fieldsAvailable.length > 0 || selectedField ? (
            <CustomFieldSelector
              selectedField={selectedField}
              fieldsAvailable={fieldsAvailable}
              triggerClassName="h-9 border-[var(--pfm-border,#e2e8f0)] text-xs [@media(pointer:coarse)]:h-11"
              inputClassName="h-9 text-xs [@media(pointer:coarse)]:h-11"
              compact
              onFieldChange={value => onFieldChange(value)}
            />
          ) : (
            <div className="flex h-9 items-center rounded-[var(--pfm-radius-control,0.5rem)] bg-[var(--pfm-surface-subtle,#f8fafc)] px-3 text-xs text-[var(--pfm-text-muted,#64748b)] [@media(pointer:coarse)]:h-11">
              -
            </div>
          )}
        </section>

        <section className="space-y-2" aria-label={t('simulation2.context.splitMode')}>
          <p className="text-xs font-medium text-[var(--pfm-text-muted,#64748b)]">{t('simulation2.context.splitMode')}</p>
          <div className="grid grid-cols-3 gap-2">
            {VISUALIZATION_SPLIT_MODE_OPTIONS.map(option => {
              const Icon = SPLIT_MODE_ICONS[option.value];
              const isActive = splitMode === option.value;
              const isAvailable = splitCapabilities[option.value];
              const optionTitle = t(option.titleKey);
              const unavailableReason = t('simulation2.context.splitUnavailable');
              const buttonTitle = isAvailable
                ? optionTitle
                : `${optionTitle}. ${unavailableReason}`;

              return (
                <Button
                  key={option.value}
                  type="button"
                  variant={isActive ? 'default' : 'outline'}
                  size="sm"
                  className="h-9 gap-1 border-[var(--pfm-border,#e2e8f0)] px-2 text-xs [@media(pointer:coarse)]:h-11"
                  disabled={!isAvailable}
                  title={buttonTitle}
                  aria-label={buttonTitle}
                  aria-describedby={!isAvailable ? splitCapabilityHintId : undefined}
                  aria-pressed={isActive}
                  onClick={() => onSplitModeChange(option.value)}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {option.shortLabel}
                </Button>
              );
            })}
          </div>
          {hasUnavailableSplitMode && (
            <p id={splitCapabilityHintId} className="text-xs leading-5 text-amber-700">
              {t('simulation2.context.splitUnavailable')}
            </p>
          )}
          <div className="flex min-h-9 items-center justify-between gap-2 rounded-[var(--pfm-radius-control,0.5rem)] bg-[var(--pfm-surface-subtle,#f8fafc)] px-3 text-xs">
            <span className="text-[var(--pfm-text-muted,#64748b)]">{t('simulation2.context.activePane')}</span>
            <span className="font-medium text-[var(--pfm-primary,#1d4ed8)]">{selectedPaneLabel}</span>
          </div>
        </section>

        <section className="space-y-2 border-t border-[var(--pfm-border,#e2e8f0)] pt-4" aria-label={t('simulation2.context.cacheSettings')}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--pfm-text-muted,#64748b)]">
              <HardDriveDownload className="h-3.5 w-3.5" />
              {t('simulation2.context.cacheSettings')}
            </div>
            <span
              className="font-mono text-[11px] text-[var(--pfm-text-muted,#64748b)]"
              title={t('simulation2.context.cacheStoredInBrowser')}
            >
              0-{cacheMaxStepsPerDirection}
            </span>
          </div>
          <CacheStepControl
            label={t('simulation2.context.cachePrevious')}
            value={cachePreviousSteps}
            max={cacheMaxStepsPerDirection}
            onChange={onCachePreviousStepsChange}
          />
          <CacheStepControl
            label={t('simulation2.context.cacheNext')}
            value={cacheNextSteps}
            max={cacheMaxStepsPerDirection}
            onChange={onCacheNextStepsChange}
          />
        </section>

        <section className="grid grid-cols-2 gap-2 border-t border-[var(--pfm-border,#e2e8f0)] pt-4" aria-label={t('simulation2.tabs.visualization')}>
          <Button
            type="button"
            size="sm"
            className="h-9 text-xs [@media(pointer:coarse)]:h-11"
            disabled={!canOpenVisualization || isOpeningVisualization}
            title={openVisualizationTitle}
            onClick={() => void onOpenVisualization()}
          >
            {isOpeningVisualization ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin motion-reduce:animate-none" /> : <Eye className="mr-1.5 h-3.5 w-3.5" />}
            {t('simulation2.open')}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 border-[var(--pfm-border,#e2e8f0)] text-xs [@media(pointer:coarse)]:h-11"
            disabled={!canCloseVisualization || isClosingVisualization}
            title={t('simulation2.closeVisualization')}
            onClick={() => void onCloseVisualization()}
          >
            {isClosingVisualization ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin motion-reduce:animate-none" /> : <EyeOff className="mr-1.5 h-3.5 w-3.5" />}
            {t('simulation2.close')}
          </Button>
        </section>

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-9 w-full border-[var(--pfm-border,#e2e8f0)] text-xs [@media(pointer:coarse)]:h-11"
          onClick={onShowResultExplorerTab}
        >
          <FolderSearch className="mr-1.5 h-3.5 w-3.5" />
          {t('simulation2.tabs.resultExplorer')}
        </Button>

        <Separator className="bg-[var(--pfm-border,#e2e8f0)]" />

        <section className="space-y-2" aria-label={t('simulation2.context.viewerTools')}>
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--pfm-text-muted,#64748b)]">
            <SlidersHorizontal className="h-3.5 w-3.5" />
            {t('simulation2.context.viewerTools')}
          </div>
          <div
            ref={onToolsPortalElementChange}
            className="min-h-[360px] rounded-[var(--pfm-radius-panel,0.75rem)] bg-[var(--pfm-surface-inset,#f8fafc)] p-2"
          >
            {!resultId && (
              <div className="flex min-h-[320px] items-center justify-center rounded-[var(--pfm-radius-control,0.5rem)] border border-dashed border-[var(--pfm-border-strong,#cbd5e1)] px-3 text-center text-xs text-[var(--pfm-text-muted,#64748b)]">
                {t('simulation2.context.viewerToolsEmpty')}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
