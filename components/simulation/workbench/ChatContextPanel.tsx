'use client';

import { Download, Eye, FolderSearch, Play } from 'lucide-react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import { LAB_SIMULATION_PREVIEW_FILENAME } from '@/lib/api/simulations';

interface ChatContextPanelProps {
  simulationId: string | null;
  jobId: string | null;
  statusLabel: string;
  inputFileContent: string | null;
  canStartSimulation: boolean;
  isLoading: boolean;
  isEditing: boolean;
  onStartSimulation: () => void | Promise<void>;
  onShowVisualizationTab: () => void;
  onShowResultExplorerTab: () => void;
}

function downloadInputFile(content: string) {
  const blob = new Blob([content], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = LAB_SIMULATION_PREVIEW_FILENAME;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function ChatContextPanel({
  simulationId,
  jobId,
  statusLabel,
  inputFileContent,
  canStartSimulation,
  isLoading,
  isEditing,
  onStartSimulation,
  onShowVisualizationTab,
  onShowResultExplorerTab,
}: ChatContextPanelProps) {
  const { t } = useOptionalLanguage();

  return (
    <div className="flex h-full min-h-0 flex-col overflow-auto bg-[var(--pfm-surface,#fff)] text-[var(--pfm-text,#0f172a)]">
      <div className="border-b border-[var(--pfm-border,#e2e8f0)] px-4 py-3">
        <h2 className="text-base font-semibold tracking-tight">{t('simulation2.context.title')}</h2>
        <p className="mt-0.5 text-xs text-[var(--pfm-text-muted,#64748b)]">
          {t('simulation2.context.simulation')}
        </p>
      </div>

      <div className="space-y-4 p-4">
        <section className="space-y-2" aria-label={t('simulation2.context.title')}>
          <div className="rounded-[var(--pfm-radius-panel,0.75rem)] bg-[var(--pfm-surface-subtle,#f8fafc)] p-3 text-xs">
            <div className="flex min-h-7 items-center justify-between gap-3">
              <span className="text-[var(--pfm-text-muted,#64748b)]">{t('simulation2.context.status')}</span>
              <span className="min-w-0 truncate rounded-full bg-[var(--pfm-primary-soft,#eff6ff)] px-2 py-1 text-right font-medium text-[var(--pfm-primary,#1d4ed8)]">
                {statusLabel}
              </span>
            </div>
            <div className="flex min-h-7 items-center justify-between gap-3">
              <span className="text-[var(--pfm-text-muted,#64748b)]">{t('simulation2.context.simulation')}</span>
              <span className="min-w-0 truncate text-right font-mono" title={simulationId ?? '-'}>
                {simulationId ?? '-'}
              </span>
            </div>
            <div className="flex min-h-7 items-center justify-between gap-3">
              <span className="text-[var(--pfm-text-muted,#64748b)]">{t('simulation2.context.job')}</span>
              <span className="min-w-0 truncate text-right font-mono" title={jobId ?? '-'}>
                {jobId ?? '-'}
              </span>
            </div>
          </div>
        </section>

        <section className="grid grid-cols-2 gap-2" aria-label={t('simulation2.context.title')}>
          <Button
            type="button"
            size="sm"
            className="h-9 text-xs [@media(pointer:coarse)]:h-11"
            disabled={isLoading || !canStartSimulation || isEditing}
            onClick={() => void onStartSimulation()}
          >
            <Play className="mr-1.5 h-3.5 w-3.5" />
            {t('simulation2.toolbar.start')}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 border-[var(--pfm-border,#e2e8f0)] text-xs [@media(pointer:coarse)]:h-11"
            onClick={onShowVisualizationTab}
          >
            <Eye className="mr-1.5 h-3.5 w-3.5" />
            {t('simulation2.tabs.visualization')}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 border-[var(--pfm-border,#e2e8f0)] text-xs [@media(pointer:coarse)]:h-11"
            onClick={onShowResultExplorerTab}
          >
            <FolderSearch className="mr-1.5 h-3.5 w-3.5" />
            {t('simulation2.context.result')}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 border-[var(--pfm-border,#e2e8f0)] text-xs [@media(pointer:coarse)]:h-11"
            disabled={!inputFileContent}
            onClick={() => {
              if (inputFileContent) downloadInputFile(inputFileContent);
            }}
          >
            <Download className="mr-1.5 h-3.5 w-3.5" />
            {t('simulation2.context.input')}
          </Button>
        </section>
      </div>
    </div>
  );
}
