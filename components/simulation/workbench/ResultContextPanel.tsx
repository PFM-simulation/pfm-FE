'use client';

import type { ReactNode } from 'react';
import { ScanSearch, StopCircle } from 'lucide-react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import type { ResultSummary } from '@/lib/api/results';
import { VisualizationRequestButton } from './VisualizationRequestButton';

interface ResultContextPanelProps {
  selectedResult: ResultSummary | null;
  selectedField: string | null;
  canOpenVisualization: boolean;
  canRequestVisualization: boolean;
  visualizationPending: boolean;
  actionsDisabled: boolean;
  openVisualizationTitle: string;
  canCancelVisualizationPreparation: boolean;
  onOpenVisualization: (result: ResultSummary, preferredField?: string | null) => void;
  onCancelVisualizationPreparation: () => void | Promise<void>;
  onShowVisualizationTab: () => void;
  jobLogPanel?: ReactNode;
}

export function ResultContextPanel({
  selectedResult,
  selectedField,
  canOpenVisualization,
  canRequestVisualization,
  visualizationPending,
  actionsDisabled,
  openVisualizationTitle,
  canCancelVisualizationPreparation,
  onOpenVisualization,
  onCancelVisualizationPreparation,
  onShowVisualizationTab,
  jobLogPanel = null,
}: ResultContextPanelProps) {
  const { t } = useOptionalLanguage();

  return (
    <div className="flex h-full min-h-0 flex-col overflow-auto bg-[var(--pfm-surface,#fff)] text-[var(--pfm-text,#0f172a)]">
      <div className="space-y-4 p-4">
        <section className="grid grid-cols-2 gap-2" aria-label={t('simulation2.context.result')}>
          <VisualizationRequestButton
            canOpen={!!selectedResult && canOpenVisualization}
            canRequest={selectedResult?.status === 'completed' && canRequestVisualization}
            disabled={actionsDisabled || visualizationPending}
            isPending={visualizationPending}
            title={openVisualizationTitle}
            onClick={() => {
              if (selectedResult) onOpenVisualization(selectedResult, selectedField);
            }}
          />
          {canCancelVisualizationPreparation ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 border-[var(--pfm-status-warning,#a15c07)] text-xs text-[var(--pfm-status-warning,#a15c07)] [@media(pointer:coarse)]:h-11"
              onClick={() => void onCancelVisualizationPreparation()}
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
              onClick={onShowVisualizationTab}
            >
              <ScanSearch className="mr-1.5 h-3.5 w-3.5" />
              {t('simulation2.tabs.visualization')}
            </Button>
          )}
        </section>

        {jobLogPanel}
      </div>
    </div>
  );
}
