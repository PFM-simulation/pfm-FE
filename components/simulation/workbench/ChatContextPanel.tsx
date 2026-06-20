'use client';

import type { ReactNode } from 'react';
import { Copy, Download, Eye, FolderSearch, Pencil, Play } from 'lucide-react';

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
  onToggleParameterEditing: () => void;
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
  onToggleParameterEditing,
  onShowVisualizationTab,
  onShowResultExplorerTab,
  parameterPanel,
  inputFileCard,
}: ChatContextPanelProps) {
  return (
    <div className="flex h-full min-h-0 flex-col overflow-auto p-3">
      <div className="space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-950">Run Context</h2>
          <div className="mt-2 space-y-1.5 text-xs">
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">status</span>
              <span className="min-w-0 truncate text-right text-slate-900">{statusLabel}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">simulation</span>
              <span className="min-w-0 truncate text-right font-mono text-slate-900" title={simulationId ?? '-'}>
                {simulationId ?? '-'}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">job</span>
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
            실행
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 text-xs"
            onClick={onToggleParameterEditing}
          >
            <Pencil className="mr-1.5 h-3.5 w-3.5" />
            파라미터
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 text-xs"
            onClick={onShowVisualizationTab}
          >
            <Eye className="mr-1.5 h-3.5 w-3.5" />
            시각화
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 text-xs"
            onClick={onShowResultExplorerTab}
          >
            <FolderSearch className="mr-1.5 h-3.5 w-3.5" />
            Result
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
              Input
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 text-xs"
              onClick={() => void navigator.clipboard.writeText(inputFileContent)}
            >
              <Copy className="mr-1.5 h-3.5 w-3.5" />
              복사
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
