'use client';

import type { ReactNode } from 'react';
import { Copy, Download, Eye, FolderSearch, Play } from 'lucide-react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';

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
  parameterPanel: ReactNode;
  inputFileCard: ReactNode;
}

function downloadInputFile(content: string) {
  const blob = new Blob([content], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'AA_PFM_input.TXT';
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
  parameterPanel,
  inputFileCard,
}: ChatContextPanelProps) {
  const { t } = useOptionalLanguage();

  return (
    <div className="flex h-full min-h-0 flex-col overflow-auto p-3">
      <div className="space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-950">{t('simulation2.context.title')}</h2>
          <div className="mt-2 space-y-1.5 text-xs">
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">{t('simulation2.context.status')}</span>
              <span className="min-w-0 truncate text-right text-slate-900">{statusLabel}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">{t('simulation2.context.simulation')}</span>
              <span className="min-w-0 truncate text-right font-mono text-slate-900" title={simulationId ?? '-'}>
                {simulationId ?? '-'}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">{t('simulation2.context.job')}</span>
              <span className="min-w-0 truncate text-right font-mono text-slate-900" title={jobId ?? '-'}>
                {jobId ?? '-'}
              </span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            size="sm"
            className="h-8 text-xs"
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
            className="h-8 text-xs"
            onClick={onShowVisualizationTab}
          >
            <Eye className="mr-1.5 h-3.5 w-3.5" />
            {t('simulation2.tabs.visualization')}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 text-xs"
            onClick={onShowResultExplorerTab}
          >
            <FolderSearch className="mr-1.5 h-3.5 w-3.5" />
            {t('simulation2.context.result')}
          </Button>
        </div>

        {inputFileContent && (
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 text-xs"
              onClick={() => downloadInputFile(inputFileContent)}
            >
              <Download className="mr-1.5 h-3.5 w-3.5" />
              {t('simulation2.context.input')}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 text-xs"
              onClick={() => void navigator.clipboard.writeText(inputFileContent)}
            >
            <Copy className="mr-1.5 h-3.5 w-3.5" />
              {t('simulation2.context.copy')}
            </Button>
          </div>
        )}

        <Separator />

        {parameterPanel}
        {inputFileCard}
      </div>
    </div>
  );
}
