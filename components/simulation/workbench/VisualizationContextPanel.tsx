'use client';

import { type ReactNode } from 'react';

import { CustomFieldSelector } from '@/components/simulation/viewer/CustomFieldSelector';
import { IntegratedChartsButton } from '@/components/simulation/viewer/integrated/IntegratedChartsButton';
import {
  ElectricPotentialPanel,
  type ElectricPotentialConversionEvent,
} from '@/components/simulation/viewer/ElectricPotentialPanel';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { ContextInformationDisclosure } from './ContextInformationDisclosure';
import { ContextPanelSection } from './ContextPanelSection';
import { JobInputPreview } from './JobInputPreview';
import {
  VisualizationResultSelector,
  type VisualizationResultSelectorProps,
} from './VisualizationResultSelector';
import { WORKBENCH_DISCLOSURE_KEYS } from './workbenchPreferencesStorage';
import { useMobileWorkbenchPresentation } from './useMobileWorkbenchPresentation';
import { VisualizationDownloadAvailabilityProvider } from '@/components/simulation/viewer/downloads/VisualizationDownloadAvailability';
import { useAdminRunningNodesPreview } from './useAdminRunningNodesPreview';

interface VisualizationContextPanelProps {
  simulationId?: string | null;
  adminOwnerUserId?: string | null;
  runningJobNodes?: string[];
  hasJobSnapshot?: boolean;
  hasJobNodesError?: boolean;
  areJobNodesLoading?: boolean;
  onRefreshRunningJobNodes?: () => void;
  resultSelectorProps: Omit<
    VisualizationResultSelectorProps,
    'layout' | 'secondaryAction' | 'showLabel'
  >;
  resultId: string | null;
  isImported?: boolean;
  resultSummaryContent: ReactNode;
  runProgress: ReactNode;
  downloadContent?: ReactNode;
  selectedField: string | null;
  fieldsAvailable: string[];
  selectedPaneIndex: number;
  electricPotentialTimestep: number | null;
  isElectricPotentialActive: boolean;
  onElectricPotentialConversionStateChange: (event: ElectricPotentialConversionEvent) => void;
  onFieldChange: (field: string | null) => void;
  onToolsPortalElementChange: (element: HTMLDivElement | null) => void;
}

export function VisualizationContextPanel({
  simulationId = null,
  adminOwnerUserId = null,
  runningJobNodes = [],
  hasJobSnapshot = false,
  hasJobNodesError = false,
  areJobNodesLoading = false,
  onRefreshRunningJobNodes,
  resultSelectorProps,
  resultId,
  isImported = false,
  resultSummaryContent,
  runProgress,
  downloadContent,
  selectedField,
  fieldsAvailable,
  selectedPaneIndex,
  electricPotentialTimestep,
  isElectricPotentialActive,
  onElectricPotentialConversionStateChange,
  onFieldChange,
  onToolsPortalElementChange,
}: VisualizationContextPanelProps) {
  const { t } = useOptionalLanguage();
  const mobilePresentation = useMobileWorkbenchPresentation();
  const isMobilePresentation = mobilePresentation === true;
  const canShowRunningNodes = mobilePresentation === false && Boolean(simulationId);
  const canQueryAdminNodes = canShowRunningNodes && Boolean(adminOwnerUserId);
  const runningNodesPreview = useAdminRunningNodesPreview({
    simulationId,
    ownerUserId: adminOwnerUserId,
    enabled: canQueryAdminNodes,
  });
  const runningNodes = runningJobNodes.length > 0
    ? runningJobNodes
    : runningNodesPreview.nodes;
  const graphJobId = resultSelectorProps.selectedJobId;
  const graphJobLabel = resultSelectorProps.options.find(option => option.jobId === graphJobId)?.jobTitle;

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-[var(--pfm-surface,#fff)] text-[var(--pfm-text,#0f172a)]">
      <ContextInformationDisclosure
        className="shrink-0 border-b border-[var(--pfm-border,#e2e8f0)] px-4 py-3"
        popoverClassName="w-72"
        contentClassName="max-h-[min(70vh,40rem)] overflow-y-auto"
        contentRole="dialog"
        previewLabel={t('simulation2.results.overview')}
        onPreviewOpen={() => {
          if (!canShowRunningNodes) return;
          runningNodesPreview.load();
          onRefreshRunningJobNodes?.();
        }}
        heading={<h2 className="text-base font-semibold tracking-tight">{t('simulation2.tabs.visualization')}</h2>}
      >
        {canShowRunningNodes && (
          <div className="mb-3 border-b border-[var(--pfm-border,#e2e8f0)] pb-3 text-xs" aria-live="polite">
            <p className="font-semibold">{t('simulation2.visualization.runningNodes')}</p>
            <p className="mt-1 break-words font-mono">
              {runningNodes.length > 0
                ? runningNodes.join(', ')
                : runningNodesPreview.status === 'loading' || areJobNodesLoading || (!hasJobSnapshot && !hasJobNodesError && runningNodesPreview.status === 'idle')
                ? t('simulation2.visualization.runningNodesLoading')
                : runningNodesPreview.status === 'error' || (hasJobNodesError && !hasJobSnapshot)
                  ? t('simulation2.visualization.runningNodesError')
                  : t('simulation2.visualization.runningNodesEmpty')}
            </p>
          </div>
        )}
        {resultSummaryContent}
      </ContextInformationDisclosure>

      <div className="min-h-0 flex-1 overflow-auto">
        {isImported ? <ContextPanelSection title={t('simulation2.jobResults.statusImported')} persistenceKey={WORKBENCH_DISCLOSURE_KEYS.importedResult}>
          <p className="text-xs leading-5" data-imported-result-notice>{t('simulation2.vtkUpload.importedNotice')}</p>
        </ContextPanelSection> : runProgress}
        {!isMobilePresentation && (
          <ContextPanelSection
            key={WORKBENCH_DISCLOSURE_KEYS.visualizationResult}
            title={t('simulation2.visualization.resultSelectorLabel')}
            persistenceKey={WORKBENCH_DISCLOSURE_KEYS.visualizationResult}
          >
            <VisualizationResultSelector
              {...resultSelectorProps}
              layout="panel"
              showLabel={false}
            />
          </ContextPanelSection>
        )}

        {!isImported && <JobInputPreview jobId={resultSelectorProps.selectedJobId} />}

        <ContextPanelSection
          key={WORKBENCH_DISCLOSURE_KEYS.visualizationTools}
          title={t('simulation2.context.viewerTools')}
          persistenceKey={WORKBENCH_DISCLOSURE_KEYS.visualizationTools}
        >
          <VisualizationDownloadAvailabilityProvider enabled={isMobilePresentation}>
          <div className="space-y-6">
            {!isImported && downloadContent}
            {/* CSV belongs to the Job: keep its request/Worker alive when the VTK Result or pane changes. */}
            {!isImported && graphJobId && <IntegratedChartsButton key={graphJobId} jobId={graphJobId} jobLabel={graphJobLabel ?? graphJobId} />}
            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-[var(--pfm-text,#0f172a)]">
                {t('simulation2.context.fieldSelection')}
              </h4>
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
            </div>

            <div
              ref={onToolsPortalElementChange}
              className="border-t border-[var(--pfm-border-strong,#cbd5e1)] pt-5"
            >
              {!resultId && (
                <div className="border-l-2 border-[var(--pfm-border-strong,#cbd5e1)] py-2 pl-3 pr-2 text-xs leading-5 text-[var(--pfm-text-muted,#64748b)]">
                  {t('simulation2.context.viewerToolsEmpty')}
                </div>
              )}
            </div>

            {!isImported && <div className="space-y-2 border-t border-[var(--pfm-border-strong,#cbd5e1)] pt-5">
              <h4 className="text-xs font-semibold text-[var(--pfm-text,#0f172a)]">
                {t('simulation2.electricPotential.title')}
              </h4>
              <ElectricPotentialPanel
                resultId={resultId}
                timestep={electricPotentialTimestep}
                fieldsAvailable={fieldsAvailable}
                paneIndex={selectedPaneIndex}
                isElectricPotentialActive={isElectricPotentialActive}
                onConversionStateChange={onElectricPotentialConversionStateChange}
              />
            </div>}
          </div>
          </VisualizationDownloadAvailabilityProvider>
        </ContextPanelSection>

      </div>
    </div>
  );
}
