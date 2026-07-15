'use client';

import { Eye, Loader2, ScanSearch } from 'lucide-react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import type { ResultSummary } from '@/lib/api/results';
import { formatRelativeTime } from '@/lib/utils';

interface ResultContextPanelProps {
  selectedResult: ResultSummary | null;
  selectedField: string | null;
  visualizationPending: boolean;
  actionsDisabled: boolean;
  onOpenVisualization: (result: ResultSummary, preferredField?: string | null) => void;
  onShowVisualizationTab: () => void;
}

export function ResultContextPanel({
  selectedResult,
  selectedField,
  visualizationPending,
  actionsDisabled,
  onOpenVisualization,
  onShowVisualizationTab,
}: ResultContextPanelProps) {
  const { t } = useOptionalLanguage();
  const canOpenVisualization = selectedResult?.status === 'completed';

  return (
    <div className="flex h-full min-h-0 flex-col overflow-auto bg-[var(--pfm-surface,#fff)] text-[var(--pfm-text,#0f172a)]">
      <div className="border-b border-[var(--pfm-border,#e2e8f0)] px-4 py-3">
        <h2 className="text-base font-semibold tracking-tight">{t('simulation2.context.result')}</h2>
        <p className="mt-0.5 text-xs text-[var(--pfm-text-muted,#64748b)]">
          {selectedResult?.resultId ?? '-'}
        </p>
      </div>

      <div className="space-y-4 p-4">
        <section className="space-y-3" aria-label={t('simulation2.context.result')}>
          <div className="rounded-[var(--pfm-radius-panel,0.75rem)] bg-[var(--pfm-surface-subtle,#f8fafc)] p-3 text-xs">
            <div className="flex min-h-7 justify-between gap-3">
              <span className="text-[var(--pfm-text-muted,#64748b)]">{t('simulation2.context.result')}</span>
              <span className="min-w-0 truncate text-right font-mono" title={selectedResult?.resultId ?? '-'}>
                {selectedResult?.resultId ?? '-'}
              </span>
            </div>
            <div className="flex min-h-7 justify-between gap-3">
              <span className="text-[var(--pfm-text-muted,#64748b)]">{t('simulation2.context.job')}</span>
              <span className="min-w-0 truncate text-right font-mono" title={selectedResult?.jobId ?? '-'}>
                {selectedResult?.jobId ?? '-'}
              </span>
            </div>
            <div className="flex min-h-7 justify-between gap-3">
              <span className="text-[var(--pfm-text-muted,#64748b)]">{t('simulation2.context.created')}</span>
              <span className="min-w-0 truncate text-right">
                {selectedResult ? formatRelativeTime(selectedResult.createdAt) : '-'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Badge variant={selectedResult?.status === 'completed' ? 'default' : 'secondary'} className="min-h-6 rounded-full px-2 text-xs">
              {selectedResult?.status ?? 'none'}
            </Badge>
            {selectedField && (
              <Badge variant="outline" className="min-h-6 max-w-full truncate rounded-full border-[var(--pfm-border,#e2e8f0)] px-2 text-xs">
                {selectedField}
              </Badge>
            )}
          </div>
        </section>

        <section className="grid grid-cols-2 gap-2 border-t border-[var(--pfm-border,#e2e8f0)] pt-4" aria-label={t('simulation2.context.result')}>
          <Button
            type="button"
            size="sm"
            className="h-9 text-xs [@media(pointer:coarse)]:h-11"
            disabled={!selectedResult || !canOpenVisualization || visualizationPending || actionsDisabled}
            onClick={() => selectedResult && onOpenVisualization(selectedResult, selectedField)}
          >
            {visualizationPending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin motion-reduce:animate-none" /> : <Eye className="mr-1.5 h-3.5 w-3.5" />}
            {t('simulation2.open')}
          </Button>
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
        </section>
      </div>
    </div>
  );
}
