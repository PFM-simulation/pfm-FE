'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Eye, Maximize2, Minimize2 } from 'lucide-react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import styles from './WorkbenchView.module.css';

interface VisualizationWorkbenchViewProps {
  showVisualization: boolean;
  initialGridPreview?: ReactNode;
  viewActionsPortalElement?: HTMLElement | null;
  children: ReactNode;
}

export function VisualizationWorkbenchView({
  showVisualization,
  initialGridPreview = null,
  viewActionsPortalElement = null,
  children,
}: VisualizationWorkbenchViewProps) {
  const { t } = useOptionalLanguage();
  const { toast } = useToast();
  const fullscreenContainerRef = useRef<HTMLDivElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(document.fullscreenElement === fullscreenContainerRef.current);
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const container = fullscreenContainerRef.current;
    if (!container) return;

    try {
      if (document.fullscreenElement === container) {
        await document.exitFullscreen();
        return;
      }
      if (document.fullscreenElement) await document.exitFullscreen();
      await container.requestFullscreen();
    } catch {
      toast({
        variant: 'destructive',
        title: t('simulation2.visualization.fullscreenFailed'),
      });
    }
  }, [t, toast]);
  const fullscreenLabel = isFullscreen
    ? t('simulation2.visualization.exitFullscreen')
    : t('simulation2.visualization.enterFullscreen');
  const hasVisualizationSurface = showVisualization || initialGridPreview !== null;

  return (
    <div
      ref={fullscreenContainerRef}
      className={styles.visualizationView}
      data-fullscreen={isFullscreen ? 'true' : 'false'}
    >
      {viewActionsPortalElement && hasVisualizationSurface
        ? createPortal(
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
          </Button>,
          viewActionsPortalElement,
        )
        : null}

      {hasVisualizationSurface ? (
        <div className={styles.visualizationCanvas}>
          {showVisualization ? children : initialGridPreview}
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
