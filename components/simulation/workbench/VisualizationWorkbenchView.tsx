'use client';

import type { ReactNode } from 'react';
import { Eye, Loader2 } from 'lucide-react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import styles from './WorkbenchView.module.css';

interface VisualizationWorkbenchViewProps {
  showVisualization: boolean;
  canOpenVisualization: boolean;
  openVisualizationTitle: string;
  visualizationPending: boolean;
  onOpenVisualization: () => void | Promise<void>;
  children: ReactNode;
}

export function VisualizationWorkbenchView({
  showVisualization,
  canOpenVisualization,
  openVisualizationTitle,
  visualizationPending,
  onOpenVisualization,
  children,
}: VisualizationWorkbenchViewProps) {
  const { t } = useOptionalLanguage();

  return (
    <div className={styles.visualizationView}>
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
            <Button
              type="button"
              size="sm"
              className={styles.emptyAction}
              disabled={!canOpenVisualization || visualizationPending}
              title={openVisualizationTitle}
              onClick={() => void onOpenVisualization()}
            >
              {visualizationPending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin motion-reduce:animate-none" /> : <Eye className="mr-1.5 h-3.5 w-3.5" />}
              {visualizationPending
                ? t('simulation2.visualization.requestPending')
                : t('simulation2.openVisualization')}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
