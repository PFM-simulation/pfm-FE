'use client';

import React from 'react';
import { Eye, Loader2, Maximize2, Minimize2, RotateCcw, StopCircle } from 'lucide-react';

import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { ResultExplorerPanel } from '@/components/simulation/ResultExplorerPanel';
import {
  VisualizationControlBar,
  type VisualizationControlAction,
} from '@/components/simulation/VisualizationControlBar';
import { AdvancedTramePanel } from '@/components/simulation/trame/AdvancedTramePanel';
import type { ResultSummary } from '@/lib/api/results';

type VisualizationCameraAction = Exclude<
  VisualizationControlAction,
  'field' | 'colormap' | 'timestep' | 'screenshot'
>;

interface ResultWorkspaceProps {
  selectedResultSummary: ResultSummary | null;
  actionsDisabled: boolean;
  selectedResultField: string | null;
  visualizationPending: boolean;
  onSelectedResultFieldChange: (field: string | null) => void;
  onOpenResultVisualization: (result: ResultSummary, preferredField?: string | null) => void;
  showVisualization: boolean;
  canStopJob: boolean;
  isStopJobDisabled: boolean;
  stopJobButtonTitle: string;
  isCancelJobPending: boolean;
  onStopWorkflow: () => void | Promise<unknown>;
  hasResult: boolean;
  isBackendActionPending: boolean;
  isResyncVisualizationPending: boolean;
  onResyncVisualization: () => void | Promise<void>;
  trameFullscreen: boolean;
  onTrameFullscreenChange: (open: boolean) => void;
  viewerUrl: string | null;
  trameSessionId: string | null;
  fieldsAvailable: string[];
  visualizationControlField: string | null;
  visualizationControlColormap: string;
  currentTimestep: number | null;
  totalTimesteps: number | null;
  isVisualizationControlDisabled: boolean;
  visualizationControlPending: VisualizationControlAction | null;
  visualizationControlError: string | null;
  visualizationActionError: unknown | null;
  visualizationConnectionError: unknown | null;
  onVisualizationFieldChange: (field: string) => void;
  onVisualizationColormapChange: (colormap: string) => void;
  onVisualizationTimestepCommit: (timestep: number) => void;
  onVisualizationCameraAction: (action: VisualizationCameraAction) => void;
  onVisualizationScreenshotDownload: () => void | Promise<void>;
}

function ResultWorkspaceHeader({
  canStopJob,
  isStopJobDisabled,
  stopJobButtonTitle,
  isCancelJobPending,
  onStopWorkflow,
  hasResult,
  isBackendActionPending,
  isResyncVisualizationPending,
  onResyncVisualization,
  fullscreen,
  onFullscreenChange,
}: Pick<
  ResultWorkspaceProps,
  | 'canStopJob'
  | 'isStopJobDisabled'
  | 'stopJobButtonTitle'
  | 'isCancelJobPending'
  | 'onStopWorkflow'
  | 'hasResult'
  | 'isBackendActionPending'
  | 'isResyncVisualizationPending'
  | 'onResyncVisualization'
> & {
  fullscreen: boolean;
  onFullscreenChange: (open: boolean) => void;
}) {
  const Title = fullscreen ? DialogTitle : CardTitle;

  return (
    <div className="flex items-center justify-between gap-2 border-b px-4 py-3 max-sm:flex-col max-sm:items-start max-md:px-3 max-md:py-2">
      <Title className="flex min-w-0 items-center gap-2 text-sm max-md:text-xs">
        <Eye className="h-4 w-4 text-primary max-md:h-3 max-md:w-3" />
        <span className="inline max-sm:hidden">PFM 시뮬레이션 결과 (ParaView Trame)</span>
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
        {hasResult && (
          <Button
            variant="ghost"
            size="sm"
            className="h-7 flex-shrink-0 px-2 max-md:h-8"
            onClick={onResyncVisualization}
            disabled={isBackendActionPending}
            title={isBackendActionPending ? '요청 처리 중' : '시각화 동기화(현재 세션 종료 후 재생성)'}
          >
            {isResyncVisualizationPending ? (
              <Loader2 className="mr-1 h-4 w-4 animate-spin max-md:h-3 max-md:w-3" />
            ) : (
              <RotateCcw className="mr-1 h-4 w-4 max-md:h-3 max-md:w-3" />
            )}
            <span className="text-xs max-md:text-[10px]">동기화</span>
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

export function ResultWorkspace({
  selectedResultSummary,
  actionsDisabled,
  selectedResultField,
  visualizationPending,
  onSelectedResultFieldChange,
  onOpenResultVisualization,
  showVisualization,
  canStopJob,
  isStopJobDisabled,
  stopJobButtonTitle,
  isCancelJobPending,
  onStopWorkflow,
  hasResult,
  isBackendActionPending,
  isResyncVisualizationPending,
  onResyncVisualization,
  trameFullscreen,
  onTrameFullscreenChange,
  viewerUrl,
  trameSessionId,
  fieldsAvailable,
  visualizationControlField,
  visualizationControlColormap,
  currentTimestep,
  totalTimesteps,
  isVisualizationControlDisabled,
  visualizationControlPending,
  visualizationControlError,
  visualizationActionError,
  visualizationConnectionError,
  onVisualizationFieldChange,
  onVisualizationColormapChange,
  onVisualizationTimestepCommit,
  onVisualizationCameraAction,
  onVisualizationScreenshotDownload,
}: ResultWorkspaceProps) {
  const headerProps = {
    canStopJob,
    isStopJobDisabled,
    stopJobButtonTitle,
    isCancelJobPending,
    onStopWorkflow,
    hasResult,
    isBackendActionPending,
    isResyncVisualizationPending,
    onResyncVisualization,
  };

  return (
    <>
      {selectedResultSummary && (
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

      {showVisualization && (
        <>
          <Card>
            <CardHeader className="p-0">
              <ResultWorkspaceHeader
                {...headerProps}
                fullscreen={false}
                onFullscreenChange={onTrameFullscreenChange}
              />
            </CardHeader>
            <CardContent className="p-0">
              <VisualizationControlBar
                fieldsAvailable={fieldsAvailable}
                selectedField={visualizationControlField}
                selectedColormap={visualizationControlColormap}
                currentTimestep={currentTimestep}
                totalTimesteps={totalTimesteps}
                disabled={isVisualizationControlDisabled}
                pendingAction={visualizationControlPending}
                error={visualizationControlError}
                onFieldChange={onVisualizationFieldChange}
                onColormapChange={onVisualizationColormapChange}
                onTimestepCommit={onVisualizationTimestepCommit}
                onCameraAction={onVisualizationCameraAction}
                onScreenshotDownload={onVisualizationScreenshotDownload}
              />
              {(visualizationActionError != null || visualizationConnectionError != null) && (
                <div className="border-t p-3">
                  <ApiErrorNotice
                    error={visualizationActionError || visualizationConnectionError}
                    showDetails
                    compact
                  />
                </div>
              )}
              {viewerUrl && !trameFullscreen ? (
                <iframe
                  src={viewerUrl}
                  title="PFM 시뮬레이션 결과"
                  className="h-[500px] w-full border-0 max-md:h-[400px] max-sm:h-[300px]"
                  allow="autoplay; fullscreen"
                  sandbox="allow-same-origin allow-scripts allow-popups allow-forms"
                />
              ) : trameFullscreen ? (
                <div className="flex h-[500px] w-full items-center justify-center bg-muted/20 text-xs text-muted-foreground max-md:h-[400px] max-sm:h-[300px]">
                  전체화면에서 시각화 표시 중
                </div>
              ) : (
                <div className="flex h-[500px] w-full items-center justify-center bg-muted/20 max-md:h-[400px] max-sm:h-[300px]">
                  <div className="text-center text-muted-foreground">
                    <Loader2 className="mx-auto mb-2 h-8 w-8 animate-spin" />
                    <p className="text-xs">시각화 준비 중...</p>
                  </div>
                </div>
              )}
              <div className="border-t p-4">
                <AdvancedTramePanel
                  sessionId={trameSessionId}
                  fieldsAvailable={fieldsAvailable}
                />
              </div>
            </CardContent>
          </Card>

          <Dialog open={trameFullscreen} onOpenChange={onTrameFullscreenChange}>
            <DialogContent className="flex h-[calc(100svh-2rem)] w-[calc(100vw-2rem)] max-w-none flex-col gap-0 overflow-hidden p-0 sm:rounded-lg [&>button]:hidden">
              <ResultWorkspaceHeader
                {...headerProps}
                fullscreen
                onFullscreenChange={onTrameFullscreenChange}
              />
              <div className="min-h-0 flex-1">
                {viewerUrl ? (
                  <iframe
                    src={viewerUrl}
                    title="PFM 시뮬레이션 결과 전체화면"
                    className="h-full w-full border-0"
                    allow="autoplay; fullscreen"
                    sandbox="allow-same-origin allow-scripts allow-popups allow-forms"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-muted/20">
                    <div className="text-center text-muted-foreground">
                      <Loader2 className="mx-auto mb-2 h-8 w-8 animate-spin" />
                      <p className="text-xs">시각화 준비 중...</p>
                    </div>
                  </div>
                )}
              </div>
            </DialogContent>
          </Dialog>
        </>
      )}
    </>
  );
}
