'use client';

import { useId, type ReactNode } from 'react';
import {
  Columns2,
  Grid2X2,
  Square,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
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
import { ContextPanelSection } from './ContextPanelSection';
import {
  VisualizationResultSelector,
  type VisualizationResultSelectorProps,
} from './VisualizationResultSelector';
import { WORKBENCH_DISCLOSURE_KEYS } from './workbenchPreferencesStorage';

const SPLIT_MODE_ICONS = {
  single: Square,
  'split-2': Columns2,
  'split-4': Grid2X2,
} satisfies Record<VisualizationSplitMode, typeof Square>;

interface VisualizationContextPanelProps {
  resultSelectorProps: Omit<
    VisualizationResultSelectorProps,
    'layout' | 'secondaryAction' | 'showLabel'
  >;
  resultId: string | null;
  resultSummaryContent: ReactNode;
  selectedField: string | null;
  fieldsAvailable: string[];
  visualizationStatus: string | null;
  preparationState: VisualizationPreparationState;
  splitMode: VisualizationSplitMode;
  splitCapabilities: VisualizationSplitCapabilities;
  selectedPaneLabel: string;
  selectedPaneIndex: number;
  electricPotentialTimestep: number | null;
  isElectricPotentialActive: boolean;
  onElectricPotentialConversionStateChange: (event: ElectricPotentialConversionEvent) => void;
  onFieldChange: (field: string | null) => void;
  onSplitModeChange: (mode: VisualizationSplitMode) => void;
  onViewActionsPortalElementChange: (element: HTMLDivElement | null) => void;
  onStatusPortalElementChange: (element: HTMLDivElement | null) => void;
  onToolsPortalElementChange: (element: HTMLDivElement | null) => void;
  onTimestepControlsPortalElementChange: (element: HTMLDivElement | null) => void;
}

export function VisualizationContextPanel({
  resultSelectorProps,
  resultId,
  resultSummaryContent,
  selectedField,
  fieldsAvailable,
  visualizationStatus,
  preparationState,
  splitMode,
  splitCapabilities,
  selectedPaneLabel,
  selectedPaneIndex,
  electricPotentialTimestep,
  isElectricPotentialActive,
  onElectricPotentialConversionStateChange,
  onFieldChange,
  onSplitModeChange,
  onViewActionsPortalElementChange,
  onStatusPortalElementChange,
  onToolsPortalElementChange,
  onTimestepControlsPortalElementChange,
}: VisualizationContextPanelProps) {
  const { t } = useOptionalLanguage();
  const splitCapabilityHintId = useId();
  const hasUnavailableSplitMode = !splitCapabilities['split-2'] || !splitCapabilities['split-4'];
  const preparationStatusLabels = {
    idle: '-',
    loading: t('simulation2.visualization.preparationLoading'),
    ready: t('simulation2.visualization.preparationReady'),
    failed: t('simulation2.visualization.preparationFailed'),
    cancelled: t('simulation2.visualization.preparationCancelled'),
  } satisfies Record<VisualizationPreparationState['phase'], string>;
  const preparationStatusLabel = preparationState.phase === 'idle'
    ? visualizationStatus ?? '-'
    : preparationStatusLabels[preparationState.phase];

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-[var(--pfm-surface,#fff)] text-[var(--pfm-text,#0f172a)]">
      <ContextInformationDisclosure
        className="shrink-0 border-b border-[var(--pfm-border,#e2e8f0)] px-4 py-3"
        popoverClassName="w-72"
        contentClassName="max-h-[min(70vh,40rem)] overflow-y-auto"
        contentRole="dialog"
        previewLabel={t('simulation2.results.overview')}
        heading={<h2 className="text-base font-semibold tracking-tight">{t('simulation2.tabs.visualization')}</h2>}
      >
        {resultSummaryContent}
      </ContextInformationDisclosure>

      <div className="min-h-0 flex-1 overflow-auto">
        <ContextPanelSection
          title={t('simulation2.visualization.resultSelectorLabel')}
          persistenceKey={WORKBENCH_DISCLOSURE_KEYS.visualizationResult}
          headerAccessory={<div ref={onViewActionsPortalElementChange} className="flex items-center" />}
        >
          <VisualizationResultSelector
            {...resultSelectorProps}
            layout="panel"
            showLabel={false}
          />
        </ContextPanelSection>

        <ContextPanelSection
          title={t('simulation2.context.status')}
          persistenceKey={WORKBENCH_DISCLOSURE_KEYS.visualizationStatus}
        >
          {preparationState.lastError ? (
            <p className="break-words border-l-2 border-[var(--pfm-status-warning,#a15c07)] pl-3 text-[11px] leading-5 text-[var(--pfm-status-warning,#a15c07)]" role="status">
              {preparationState.lastError}
            </p>
          ) : (
            <p className="text-xs text-[var(--pfm-text-muted,#64748b)]">
              {preparationStatusLabel}
            </p>
          )}
          <div
            ref={onStatusPortalElementChange}
            className="mt-2"
            data-testid="visualization-status-portal"
          />
        </ContextPanelSection>

        <ContextPanelSection
          title={t('simulation2.context.field')}
          persistenceKey={WORKBENCH_DISCLOSURE_KEYS.visualizationField}
        >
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
            <div className="flex min-h-9 items-center border-l-2 border-[var(--pfm-border-strong,#cbd5e1)] px-3 text-xs text-[var(--pfm-text-muted,#64748b)] [@media(pointer:coarse)]:min-h-11">
              -
            </div>
          )}
        </ContextPanelSection>

        <ContextPanelSection
          title={t('simulation2.context.splitMode')}
          persistenceKey={WORKBENCH_DISCLOSURE_KEYS.visualizationSplitMode}
        >
          <div className="space-y-2">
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
            <div className="flex min-h-9 items-center justify-between gap-2 border-t border-[var(--pfm-border,#e2e8f0)] pt-2 text-xs">
              <span className="text-[var(--pfm-text-muted,#64748b)]">{t('simulation2.context.activePane')}</span>
              <span className="font-medium text-[var(--pfm-primary,#1d4ed8)]">{selectedPaneLabel}</span>
            </div>
          </div>
        </ContextPanelSection>

        <ContextPanelSection
          title={t('simulation2.vtk.timestepJumpSize')}
          defaultOpen={false}
          persistenceKey={WORKBENCH_DISCLOSURE_KEYS.visualizationTimestep}
        >
          <div
            ref={onTimestepControlsPortalElementChange}
            data-testid="timestep-controls-portal"
          />
        </ContextPanelSection>

        <ContextPanelSection
          title={t('simulation2.electricPotential.title')}
          persistenceKey={WORKBENCH_DISCLOSURE_KEYS.visualizationElectricPotential}
        >
          <ElectricPotentialPanel
            resultId={resultId}
            timestep={electricPotentialTimestep}
            fieldsAvailable={fieldsAvailable}
            paneIndex={selectedPaneIndex}
            isElectricPotentialActive={isElectricPotentialActive}
            onConversionStateChange={onElectricPotentialConversionStateChange}
          />
        </ContextPanelSection>

        <ContextPanelSection
          title={t('simulation2.context.viewerTools')}
          persistenceKey={WORKBENCH_DISCLOSURE_KEYS.visualizationTools}
        >
          <div ref={onToolsPortalElementChange}>
            {!resultId && (
              <div className="border-l-2 border-[var(--pfm-border-strong,#cbd5e1)] py-2 pl-3 pr-2 text-xs leading-5 text-[var(--pfm-text-muted,#64748b)]">
                {t('simulation2.context.viewerToolsEmpty')}
              </div>
            )}
          </div>
        </ContextPanelSection>
      </div>
    </div>
  );
}
