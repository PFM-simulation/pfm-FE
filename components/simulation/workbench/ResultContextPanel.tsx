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
    <div className="flex h-full min-h-0 flex-col overflow-auto p-3">
      <div className="space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-950">{t('simulation2.context.result')}</h2>
          <div className="mt-2 space-y-1.5 text-xs">
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">{t('simulation2.context.result')}</span>
              <span className="min-w-0 truncate text-right font-mono text-slate-900" title={selectedResult?.resultId ?? '-'}>
                {selectedResult?.resultId ?? '-'}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">{t('simulation2.context.job')}</span>
              <span className="min-w-0 truncate text-right font-mono text-slate-900" title={selectedResult?.jobId ?? '-'}>
                {selectedResult?.jobId ?? '-'}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">{t('simulation2.context.created')}</span>
              <span className="min-w-0 truncate text-right text-slate-900">
                {selectedResult ? formatRelativeTime(selectedResult.createdAt) : '-'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <Badge variant={selectedResult?.status === 'completed' ? 'default' : 'secondary'} className="text-[10px]">
            {selectedResult?.status ?? 'none'}
          </Badge>
          {selectedField && (
            <Badge variant="outline" className="max-w-full truncate text-[10px]">
              {selectedField}
            </Badge>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            size="sm"
            className="h-8 text-xs"
            disabled={!selectedResult || !canOpenVisualization || visualizationPending || actionsDisabled}
            onClick={() => selectedResult && onOpenVisualization(selectedResult, selectedField)}
          >
            {visualizationPending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Eye className="mr-1.5 h-3.5 w-3.5" />}
            {t('simulation2.open')}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 text-xs"
            onClick={onShowVisualizationTab}
          >
            <ScanSearch className="mr-1.5 h-3.5 w-3.5" />
            {t('simulation2.tabs.visualization')}
          </Button>
        </div>
      </div>
    </div>
  );
}
