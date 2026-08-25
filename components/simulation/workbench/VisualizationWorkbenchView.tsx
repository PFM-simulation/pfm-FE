'use client';

import type { ReactNode } from 'react';
import { Eye } from 'lucide-react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import styles from './WorkbenchView.module.css';
import {
  VisualizationResultSelector,
  type VisualizationResultOption,
} from './VisualizationResultSelector';

interface VisualizationWorkbenchViewProps {
  showVisualization: boolean;
  resultOptions: VisualizationResultOption[];
  selectedResultId: string | null;
  currentResultId: string | null;
  isLoadingResults: boolean;
  hasResultsError: boolean;
  visualizationPending: boolean;
  canCancelVisualizationPreparation: boolean;
  actionsDisabled?: boolean;
  onSelectedResultChange: (resultId: string) => void;
  onOpenSelectedResult: () => void | Promise<void>;
  onCancelVisualizationPreparation: () => void | Promise<void>;
  children: ReactNode;
}

export function VisualizationWorkbenchView({
  showVisualization,
  resultOptions,
  selectedResultId,
  currentResultId,
  isLoadingResults,
  hasResultsError,
  visualizationPending,
  canCancelVisualizationPreparation,
  actionsDisabled = false,
  onSelectedResultChange,
  onOpenSelectedResult,
  onCancelVisualizationPreparation,
  children,
}: VisualizationWorkbenchViewProps) {
  const { t } = useOptionalLanguage();

  return (
    <div className={styles.visualizationView}>
      <VisualizationResultSelector
        options={resultOptions}
        selectedResultId={selectedResultId}
        currentResultId={currentResultId}
        isVisualizationActive={showVisualization}
        isLoadingResults={isLoadingResults}
        hasResultsError={hasResultsError}
        visualizationPending={visualizationPending}
        canCancelVisualizationPreparation={canCancelVisualizationPreparation}
        disabled={actionsDisabled}
        onSelectedResultChange={onSelectedResultChange}
        onOpenSelectedResult={onOpenSelectedResult}
        onCancelVisualizationPreparation={onCancelVisualizationPreparation}
      />

      {showVisualization ? (
        <div className={styles.visualizationCanvas}>
          {children}
        </div>
      ) : (
        <div className={styles.emptyVisualization}>
          <div className={styles.emptyContent}>
            <div className={styles.emptyIcon}>
              <Eye className="h-5 w-5" />
            </div>
            <p className={styles.emptyTitle}>{t('simulation2.visualization.emptyTitle')}</p>
            <p className={styles.emptyDescription}>{t('simulation2.visualization.emptyDescription')}</p>
          </div>
        </div>
      )}
    </div>
  );
}
