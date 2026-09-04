'use client';

import { type ReactNode } from 'react';
import { Eye, Maximize2, Minimize2 } from 'lucide-react';

import type { VisualizationPreparationState } from '@/components/pages/simulation/simulation2/workflowTypes';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { useMobileWorkbenchPresentation } from './useMobileWorkbenchPresentation';
import styles from './WorkbenchView.module.css';

interface VisualizationWorkbenchViewProps {
  showVisualization: boolean;
  pendingResultJobTitle?: string | null;
  isFullscreen: boolean;
  preparationState: VisualizationPreparationState;
  mobileToolbarContent?: ReactNode;
  onStatusPortalElementChange: (element: HTMLDivElement | null) => void;
  onToggleFullscreen: () => Promise<void>;
  children: ReactNode;
}

export function VisualizationWorkbenchView({
  showVisualization,
  pendingResultJobTitle = null,
  isFullscreen,
  preparationState,
  mobileToolbarContent = null,
  onStatusPortalElementChange,
  onToggleFullscreen,
  children,
}: VisualizationWorkbenchViewProps) {
  const { t } = useOptionalLanguage();
  const { toast } = useToast();
  const isMobilePresentation = useMobileWorkbenchPresentation() === true;
  const toggleFullscreen = async () => {
    try {
      await onToggleFullscreen();
    } catch {
      toast({
        variant: 'destructive',
        title: t('simulation2.visualization.fullscreenFailed'),
      });
    }
  };
  const fullscreenLabel = isFullscreen
    ? t('simulation2.visualization.exitFullscreen')
    : t('simulation2.visualization.enterFullscreen');
  const preparationStatusLabel = preparationState.lastError
    ?? (preparationState.phase === 'loading'
      ? t('simulation2.visualization.preparationLoading')
      : preparationState.phase === 'failed'
        ? t('simulation2.visualization.preparationFailed')
        : preparationState.phase === 'cancelled'
          ? t('simulation2.visualization.preparationCancelled')
          : null);

  return (
    <div
      className={styles.visualizationView}
      data-fullscreen={isFullscreen ? 'true' : 'false'}
    >
      {showVisualization && !isMobilePresentation ? (
        <div className={styles.fullscreenAction}>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className={styles.fullscreenButton}
            title={fullscreenLabel}
            aria-label={fullscreenLabel}
            aria-pressed={isFullscreen}
            onClick={() => void toggleFullscreen()}
          >
            {isFullscreen ? (
              <Minimize2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Maximize2 className="h-4 w-4" aria-hidden="true" />
            )}
          </Button>
        </div>
      ) : null}

      {!showVisualization && isMobilePresentation && mobileToolbarContent ? (
        <div className={styles.mobileEmptyToolbar}>{mobileToolbarContent}</div>
      ) : null}

      {showVisualization ? (
        <div className={styles.visualizationCanvas}>
          {children}
        </div>
      ) : pendingResultJobTitle ? (
        <div
          className={styles.pendingResultVisualization}
          role="status"
          aria-live="polite"
          data-testid="visualization-result-pending"
        >
          <div className={styles.pendingResultContent}>
            <div className={styles.pendingResultObject} aria-hidden="true">
              CMSL
            </div>
            <p className={styles.emptyTitle}>
              {t('simulation2.visualization.pendingResultTitle')}
            </p>
            <p className={styles.emptyDescription}>
              {t('simulation2.visualization.pendingResultDescription')
                .replace('{job}', pendingResultJobTitle)}
            </p>
          </div>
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

      <div
        className={styles.visualizationStatusBar}
        role="status"
        aria-live="polite"
        aria-atomic="false"
      >
        {preparationStatusLabel ? (
          <span
            className={preparationState.lastError ? styles.visualizationStatusError : styles.visualizationPreparationStatus}
          >
            {preparationStatusLabel}
          </span>
        ) : null}
        <div
          ref={onStatusPortalElementChange}
          className={styles.visualizationStatusPortal}
          data-testid="visualization-status-portal"
        />
      </div>
    </div>
  );
}
