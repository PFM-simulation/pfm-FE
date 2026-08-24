'use client';

import { useId } from 'react';
import {
  ChevronDown,
  Columns2,
  Eye,
  EyeOff,
  FolderSearch,
  Grid2X2,
  Loader2,
  SlidersHorizontal,
  Square,
  StopCircle,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { CustomFieldSelector } from '@/components/simulation/viewer/CustomFieldSelector';
import {
  ElectricPotentialPanel,
  type ElectricPotentialConversionEvent,
} from '@/components/simulation/viewer/ElectricPotentialPanel';
import {
  VISUALIZATION_SPLIT_MODE_OPTIONS,
  type VisualizationSplitCapabilities,
  type VisualizationSplitMode,
} from '@/components/simulation/viewer/visualizationSplitLayout';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import type { VisualizationPreparationState } from '@/components/pages/simulation/simulation2/workflowTypes';
import { ContextInformationDisclosure } from './ContextInformationDisclosure';
import { VisualizationRequestButtonContent } from './VisualizationRequestButtonContent';

const SPLIT_MODE_ICONS = {
  single: Square,
  'split-2': Columns2,
  'split-4': Grid2X2,
} satisfies Record<VisualizationSplitMode, typeof Square>;

interface VisualizationContextPanelProps {
  resultId: string | null;
  selectedField: string | null;
  fieldsAvailable: string[];
  visualizationStatus: string | null;
  preparationState: VisualizationPreparationState;
  isCreationUncertain: boolean;
  canRequestVisualization: boolean;
  canCloseVisualization: boolean;
  canCancelPreparation: boolean;
  openVisualizationTitle: string;
  isOpeningVisualization: boolean;
  isClosingVisualization: boolean;
  splitMode: VisualizationSplitMode;
  splitCapabilities: VisualizationSplitCapabilities;
  selectedPaneLabel: string;
  selectedPaneIndex: number;
  electricPotentialTimestep: number | null;
  isElectricPotentialActive: boolean;
  onElectricPotentialConversionStateChange: (event: ElectricPotentialConversionEvent) => void;
  onFieldChange: (field: string | null) => void;
  onOpenVisualization: () => void | Promise<void>;
  onCancelPreparation: () => void | Promise<void>;
  onCloseVisualization: () => void | Promise<void>;
  onSplitModeChange: (mode: VisualizationSplitMode) => void;
  onShowResultExplorerTab: () => void;
  onToolsPortalElementChange: (element: HTMLDivElement | null) => void;
  onTimestepControlsPortalElementChange: (element: HTMLDivElement | null) => void;
}

export function VisualizationContextPanel({
  resultId,
  selectedField,
  fieldsAvailable,
  visualizationStatus,
  preparationState,
  isCreationUncertain,
  canRequestVisualization,
  canCloseVisualization,
  canCancelPreparation,
  openVisualizationTitle,
  isOpeningVisualization,
  isClosingVisualization,
  splitMode,
  splitCapabilities,
  selectedPaneLabel,
  selectedPaneIndex,
  electricPotentialTimestep,
  isElectricPotentialActive,
  onElectricPotentialConversionStateChange,
  onFieldChange,
  onOpenVisualization,
  onCancelPreparation,
  onCloseVisualization,
  onSplitModeChange,
  onShowResultExplorerTab,
  onToolsPortalElementChange,
  onTimestepControlsPortalElementChange,
}: VisualizationContextPanelProps) {
  const { t } = useOptionalLanguage();
  const splitCapabilityHintId = useId();
  const hasUnavailableSplitMode = !splitCapabilities['split-2'] || !splitCapabilities['split-4'];
  const preparationStatusLabels = {
    idle: '-',
    creating: t('simulation2.visualization.preparationCreating'),
    initializing: t('simulation2.visualization.preparationInitializing'),
    retrying: t('simulation2.visualization.preparationRetrying'),
    ready: t('simulation2.visualization.preparationReady'),
    uncertain: t('simulation2.visualization.preparationUncertain'),
    failed: t('simulation2.visualization.preparationFailed'),
    cancelled: t('simulation2.visualization.preparationCancelled'),
  } satisfies Record<VisualizationPreparationState['phase'], string>;
  const preparationStatusLabel = preparationState.phase === 'idle'
    ? visualizationStatus ?? '-'
    : preparationStatusLabels[preparationState.phase];

  return (
    <div className="flex h-full min-h-0 flex-col overflow-auto bg-[var(--pfm-surface,#fff)] text-[var(--pfm-text,#0f172a)]">
      <ContextInformationDisclosure
        className="border-b border-[var(--pfm-border,#e2e8f0)] px-4 py-3"
        heading={<h2 className="text-base font-semibold tracking-tight">{t('simulation2.tabs.visualization')}</h2>}
      >
        <p className="truncate font-mono text-xs text-[var(--pfm-text-muted,#64748b)]" title={resultId ?? '-'}>
          {resultId ?? '-'}
        </p>
      </ContextInformationDisclosure>

      <div className="space-y-4 p-4">
        <section className="rounded-[var(--pfm-radius-panel,0.75rem)] bg-[var(--pfm-surface-subtle,#f8fafc)] p-3 text-xs" aria-label={t('simulation2.tabs.visualization')}>
          <div className="flex min-h-7 items-center justify-between gap-3">
            <span className="text-[var(--pfm-text-muted,#64748b)]">{t('simulation2.context.status')}</span>
            <span className="min-w-0 truncate rounded-full bg-[var(--pfm-primary-soft,#eff6ff)] px-2 py-1 text-right font-medium text-[var(--pfm-primary,#1d4ed8)]">
              {preparationStatusLabel}
            </span>
          </div>
          {preparationState.attempt > 0 && (
            <p className="mt-2 text-[11px] text-[var(--pfm-text-muted,#64748b)]" aria-live="polite">
              {t('simulation2.visualization.preparationAttempt')} {preparationState.attempt}
            </p>
          )}
          {preparationState.lastError && (
            <p className="mt-2 break-words text-[11px] leading-5 text-[var(--pfm-status-warning,#a15c07)]" role="status">
              {preparationState.lastError}
            </p>
          )}
          {isCreationUncertain && (
            <p className="mt-2 break-words text-[11px] leading-5 text-[var(--pfm-status-warning,#a15c07)]" role="alert">
              {t('simulation2.visualization.uncertainDescription')}
            </p>
          )}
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
            <p id={splitCapabilityHintId} className="text-xs leading-5 text-[var(--pfm-status-warning,#a15c07)]">
              {t('simulation2.context.splitUnavailable')}
            </p>
          )}
          <div className="flex min-h-9 items-center justify-between gap-2 rounded-[var(--pfm-radius-control,0.5rem)] bg-[var(--pfm-surface-subtle,#f8fafc)] px-3 text-xs">
            <span className="text-[var(--pfm-text-muted,#64748b)]">{t('simulation2.context.activePane')}</span>
            <span className="font-medium text-[var(--pfm-primary,#1d4ed8)]">{selectedPaneLabel}</span>
          </div>
        </section>

        <details
          className="group border-t border-[var(--pfm-border,#e2e8f0)] pt-4"
          aria-label={t('simulation2.vtk.timestepJumpSize')}
        >
          <summary className="flex min-h-9 cursor-pointer list-none items-center justify-between gap-2 rounded-[var(--pfm-radius-control,0.5rem)] px-2 text-xs font-semibold text-[var(--pfm-text-muted,#64748b)] outline-none transition-colors hover:bg-[var(--pfm-surface-subtle,#f8fafc)] focus-visible:ring-2 focus-visible:ring-[var(--pfm-primary,#1d4ed8)] [&::-webkit-details-marker]:hidden [@media(pointer:coarse)]:min-h-11">
            <span>{t('simulation2.vtk.timestepJumpSize')}</span>
            <ChevronDown
              aria-hidden="true"
              className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none"
            />
          </summary>
          <div className="pt-2">
            <div
              ref={onTimestepControlsPortalElementChange}
              data-testid="timestep-controls-portal"
              className="min-h-[196px] rounded-[var(--pfm-radius-panel,0.75rem)] bg-[var(--pfm-surface-inset,#f8fafc)] p-1"
            />
          </div>
        </details>

        <ElectricPotentialPanel
          resultId={resultId}
          timestep={electricPotentialTimestep}
          fieldsAvailable={fieldsAvailable}
          paneIndex={selectedPaneIndex}
          isElectricPotentialActive={isElectricPotentialActive}
          onConversionStateChange={onElectricPotentialConversionStateChange}
        />

        <section className="grid grid-cols-2 gap-2 border-t border-[var(--pfm-border,#e2e8f0)] pt-4" aria-label={t('simulation2.tabs.visualization')}>
          <Button
            type="button"
            size="sm"
            className="h-9 text-xs [@media(pointer:coarse)]:h-11"
            disabled={!canRequestVisualization || isOpeningVisualization}
            title={openVisualizationTitle}
            onClick={() => void onOpenVisualization()}
          >
            <VisualizationRequestButtonContent
              icon={<Eye className="mr-1.5 h-3.5 w-3.5" />}
              label={isCreationUncertain
                ? t('simulation2.visualization.reconnectAction')
                : t('simulation2.open')}
              isPending={isOpeningVisualization}
              pendingLabel={t('simulation2.visualization.requestPending')}
            />
          </Button>
          {canCancelPreparation ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 border-[var(--pfm-status-warning,#a15c07)] text-xs text-[var(--pfm-status-warning,#a15c07)] [@media(pointer:coarse)]:h-11"
              title={t('simulation2.visualization.cancelPreparation')}
              onClick={() => void onCancelPreparation()}
            >
              <StopCircle className="mr-1.5 h-3.5 w-3.5" />
              {t('simulation2.visualization.cancelPreparation')}
            </Button>
          ) : (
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
          )}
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
