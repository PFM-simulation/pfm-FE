'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';

import { ResultWorkspace } from '@/components/pages/simulation/simulation2/ResultWorkspace';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { CustomFieldSelector } from '@/components/simulation/viewer/CustomFieldSelector';
import { IntegratedChartsButton } from '@/components/simulation/viewer/integrated/IntegratedChartsButton';
import { VisualizationWorkbenchView } from '@/components/simulation/workbench/VisualizationWorkbenchView';
import { Button } from '@/components/ui/button';
import type { ResultDetail } from '@/lib/api/admin';
import styles from './AdminResultVisualization.module.css';

interface AdminResultVisualizationProps {
  fieldsAvailable: string[];
  result: ResultDetail;
  selectedField: string;
  onSelectedFieldChange: (field: string) => void;
}

const READY_PREPARATION_STATE = {
  phase: 'ready',
  resultId: null,
  startedAt: null,
  lastCheckedAt: null,
  lastError: null,
} as const;

export function AdminResultVisualization({
  fieldsAvailable,
  result,
  selectedField,
  onSelectedFieldChange,
}: AdminResultVisualizationProps) {
  const { t } = useOptionalLanguage();
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const [statusPortalElement, setStatusPortalElement] = useState<HTMLDivElement | null>(null);
  const [toolsPortalElement, setToolsPortalElement] = useState<HTMLDivElement | null>(null);
  const [isToolsOpen, setIsToolsOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(document.fullscreenElement === surfaceRef.current);
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const surface = surfaceRef.current;
    if (!surface) return;

    if (document.fullscreenElement === surface) {
      await document.exitFullscreen();
      return;
    }

    await surface.requestFullscreen();
  }, []);

  return (
    <div
      ref={surfaceRef}
      className={styles.workspace}
      aria-label="Result visualization workspace"
      data-testid="admin-result-visualization-workspace"
    >
      <div className={styles.viewer}>
        <VisualizationWorkbenchView
          showVisualization
          isFullscreen={isFullscreen}
          preparationState={{ ...READY_PREPARATION_STATE, resultId: result.resultId }}
          onStatusPortalElementChange={setStatusPortalElement}
          onToggleFullscreen={toggleFullscreen}
        >
          <ResultWorkspace
            mode="viewer"
            className="h-full min-h-0"
            selectedResultSummary={null}
            selectedResultDetail={result}
            selectedResultField={selectedField}
            onSelectedResultFieldChange={field => onSelectedFieldChange(field ?? '')}
            showVisualization
            visualizationResultId={result.resultId}
            visualizationJobId={result.jobId}
            visualizationJobStatus={result.summary.jobStatus ?? result.status}
            visualizationStatusPortalElement={statusPortalElement}
            preferExternalVisualizationTools
            visualizationToolsPortalElement={toolsPortalElement}
            visualizationToolbarStartContent={(
              <Button type="button" variant="outline" size="icon" className={styles.toolsToggle}
                aria-label={t('simulation2.context.viewerTools')} aria-expanded={isToolsOpen}
                onClick={() => setIsToolsOpen(open => !open)}>
                <SlidersHorizontal className="h-4 w-4" />
              </Button>
            )}
            fieldsAvailable={fieldsAvailable}
            keyboardShortcutsEnabled
          />
        </VisualizationWorkbenchView>
      </div>
      {/* Keep tools mounted outside the canvas flex column, including while the mobile panel is closed. */}
      <aside className={styles.tools} data-open={isToolsOpen} aria-label={t('simulation2.context.viewerTools')}>
        <div className={styles.toolsHeader}>
          <h3 className="text-sm font-semibold">{t('simulation2.context.viewerTools')}</h3>
          <Button type="button" variant="ghost" size="icon" className={styles.toolsToggle}
            aria-label={t('simulation2.close')} onClick={() => setIsToolsOpen(false)}>
            <X className="h-4 w-4" />
          </Button>
        </div>
        <div className={styles.toolsContent}>
          <div className="space-y-2">
            <p className="text-xs font-semibold">{t('simulation2.context.fieldSelection')}</p>
            <CustomFieldSelector selectedField={selectedField} fieldsAvailable={fieldsAvailable}
              compact onFieldChange={onSelectedFieldChange} />
          </div>
          <IntegratedChartsButton jobId={result.jobId} jobLabel={result.jobId} />
          <div ref={setToolsPortalElement} data-testid="admin-visualization-tools-portal" />
        </div>
      </aside>
    </div>
  );
}
