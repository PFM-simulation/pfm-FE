'use client';

import React from 'react';
import { Eye, Loader2, Maximize2, Minimize2, StopCircle } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { ResultExplorerPanel } from '@/components/simulation/ResultExplorerPanel';
import { VtkResultViewer } from '@/components/simulation/VtkResultViewer';
import type { ResultSummary } from '@/lib/api/results';

interface ResultWorkspaceProps {
  mode?: 'all' | 'explorer' | 'viewer';
  className?: string;
  preferExternalVisualizationTools?: boolean;
  visualizationToolsPortalElement?: HTMLElement | null;
  selectedResultSummary: ResultSummary | null;
  actionsDisabled: boolean;
  selectedResultField: string | null;
  visualizationPending: boolean;
  onSelectedResultFieldChange: (field: string | null) => void;
  onOpenResultVisualization: (result: ResultSummary, preferredField?: string | null) => void;
  showVisualization: boolean;
  visualizationResultId: string | null;
  canStopJob: boolean;
  isStopJobDisabled: boolean;
  stopJobButtonTitle: string;
  isCancelJobPending: boolean;
  onStopWorkflow: () => void | Promise<unknown>;
  visualizationFullscreen: boolean;
  onVisualizationFullscreenChange: (open: boolean) => void;
  fieldsAvailable: string[];
}

function ResultWorkspaceHeader({
  canStopJob,
  isStopJobDisabled,
  stopJobButtonTitle,
  isCancelJobPending,
  onStopWorkflow,
  fullscreen,
  onFullscreenChange,
}: Pick<
  ResultWorkspaceProps,
  | 'canStopJob'
  | 'isStopJobDisabled'
  | 'stopJobButtonTitle'
  | 'isCancelJobPending'
  | 'onStopWorkflow'
> & {
  fullscreen: boolean;
  onFullscreenChange: (open: boolean) => void;
}) {
  const Title = fullscreen ? DialogTitle : CardTitle;

  return (
    <div className="flex items-center justify-between gap-2 border-b px-4 py-3 max-sm:flex-col max-sm:items-start max-md:px-3 max-md:py-2">
      <Title className="flex min-w-0 items-center gap-2 text-sm max-md:text-xs">
        <Eye className="h-4 w-4 text-primary max-md:h-3 max-md:w-3" />
        <span className="inline max-sm:hidden">PFM 시뮬레이션 결과</span>
        <span className="hidden max-sm:inline">시뮬레이션 결과</span>
      </Title>
      <div className="flex w-auto items-center gap-2 max-sm:w-full max-md:gap-1.5">
        {canStopJob && (
          <Button
            variant="ghost"
            size="sm"
            className="h-7 flex-shrink-0 px-2 text-red-500 hover:bg-red-500/10 hover:text-red-600 max-md:h-8"
            onClick={onStopWorkflow}
            disabled={isStopJobDisabled}
            title={stopJobButtonTitle}
          >
            {isCancelJobPending ? (
              <Loader2 className="mr-1 h-4 w-4 animate-spin max-md:h-3 max-md:w-3" />
            ) : (
              <StopCircle className="mr-1 h-4 w-4 max-md:h-3 max-md:w-3" />
            )}
            <span className="text-xs max-md:text-[10px]">중단</span>
          </Button>
        )}
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7 flex-shrink-0 max-md:h-8 max-md:w-8"
          onClick={() => onFullscreenChange(!fullscreen)}
          title={fullscreen ? '전체화면 닫기' : '전체화면으로 보기'}
        >
          {fullscreen ? (
            <Minimize2 className="h-4 w-4 max-md:h-3 max-md:w-3" />
          ) : (
            <Maximize2 className="h-4 w-4 max-md:h-3 max-md:w-3" />
          )}
        </Button>
      </div>
    </div>
  );
}

function ViewerBody({
  resultId,
  fieldName,
  fieldsAvailable,
  onFieldChange,
  toolsPortalElement,
  preferExternalTools = false,
  fullscreen = false,
}: {
  resultId: string | null;
  fieldName: string | null;
  fieldsAvailable: string[];
  onFieldChange: (field: string | null) => void;
  toolsPortalElement?: HTMLElement | null;
  preferExternalTools?: boolean;
  fullscreen?: boolean;
}) {
  if (!resultId || !fieldName) {
    return (
      <div className="flex h-[420px] w-full items-center justify-center bg-muted/20 text-xs text-muted-foreground">
        시각화 가능한 필드를 선택하세요.
      </div>
    );
  }

  return (
    <VtkResultViewer
      resultId={resultId}
      fieldName={fieldName}
      fieldsAvailable={fieldsAvailable}
      fullscreen={fullscreen}
      onFieldChange={onFieldChange}
      preferExternalTools={preferExternalTools}
      toolsPortalElement={toolsPortalElement}
    />
  );
}

export function ResultWorkspace({
  mode = 'all',
  className = '',
  preferExternalVisualizationTools = false,
  visualizationToolsPortalElement = null,
  selectedResultSummary,
  actionsDisabled,
  selectedResultField,
  visualizationPending,
  onSelectedResultFieldChange,
  onOpenResultVisualization,
  showVisualization,
  visualizationResultId,
  canStopJob,
  isStopJobDisabled,
  stopJobButtonTitle,
  isCancelJobPending,
  onStopWorkflow,
  visualizationFullscreen,
  onVisualizationFullscreenChange,
  fieldsAvailable,
}: ResultWorkspaceProps) {
  const headerProps = {
    canStopJob,
    isStopJobDisabled,
    stopJobButtonTitle,
    isCancelJobPending,
    onStopWorkflow,
  };

  const shouldShowExplorer = mode !== 'viewer';
  const shouldShowViewer = mode !== 'explorer';

  return (
    <div className={className}>
      {shouldShowExplorer && selectedResultSummary && (
        <ResultExplorerPanel
          resultId={selectedResultSummary.resultId}
          initialResult={selectedResultSummary}
          actionsDisabled={actionsDisabled}
          selectedField={selectedResultField}
          visualizationPending={visualizationPending}
          onSelectedFieldChange={onSelectedResultFieldChange}
          onOpenVisualization={onOpenResultVisualization}
        />
      )}

      {shouldShowViewer && showVisualization && (
        <>
          <Card>
            <CardHeader className="p-0">
              <ResultWorkspaceHeader
                {...headerProps}
                fullscreen={false}
                onFullscreenChange={onVisualizationFullscreenChange}
              />
            </CardHeader>
            <CardContent className="p-0">
              {visualizationFullscreen ? (
                <div className="flex h-[520px] w-full items-center justify-center bg-muted/20 text-xs text-muted-foreground max-md:h-[420px] max-sm:h-[320px]">
                  전체화면에서 시각화 표시 중
                </div>
              ) : (
                <ViewerBody
                  resultId={visualizationResultId}
                  fieldName={selectedResultField}
                  fieldsAvailable={fieldsAvailable}
                  onFieldChange={onSelectedResultFieldChange}
                  preferExternalTools={preferExternalVisualizationTools}
                  toolsPortalElement={visualizationToolsPortalElement}
                />
              )}
            </CardContent>
          </Card>

          <Dialog open={visualizationFullscreen} onOpenChange={onVisualizationFullscreenChange}>
            <DialogContent className="flex h-[calc(100svh-2rem)] w-[calc(100vw-2rem)] max-w-none flex-col gap-0 overflow-hidden p-0 sm:rounded-lg [&>button]:hidden">
              <ResultWorkspaceHeader
                {...headerProps}
                fullscreen
                onFullscreenChange={onVisualizationFullscreenChange}
              />
              <div className="min-h-0 flex-1">
                <ViewerBody
                  resultId={visualizationResultId}
                  fieldName={selectedResultField}
                  fieldsAvailable={fieldsAvailable}
                  fullscreen
                  onFieldChange={onSelectedResultFieldChange}
                  preferExternalTools={false}
                />
              </div>
            </DialogContent>
          </Dialog>
        </>
      )}
    </div>
  );
}
