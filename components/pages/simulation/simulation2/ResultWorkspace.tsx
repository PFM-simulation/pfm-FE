'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Eye, Loader2, StopCircle } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ResultExplorerPanel } from '@/components/simulation/results/ResultExplorerPanel';
import { VtkResultViewer } from '@/components/simulation/viewer/VtkResultViewer';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import {
  clampSplitPercent,
  clampVisualizationPaneIndex,
  getVisualizationPaneLabels,
  type VisualizationSplitMode,
} from '@/components/simulation/viewer/visualizationSplitLayout';
import type { ResultSummary } from '@/lib/api/results';
import { cn } from '@/lib/utils';

const SPLIT_HANDLE_SIZE_PX = 10;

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
  fieldsAvailable: string[];
  visualizationSplitMode?: VisualizationSplitMode;
  visualizationPaneFields?: Array<string | null>;
  selectedVisualizationPane?: number;
  onSelectedVisualizationPaneChange?: (paneIndex: number) => void;
}

function ResultWorkspaceHeader({
  canStopJob,
  isStopJobDisabled,
  stopJobButtonTitle,
  isCancelJobPending,
  onStopWorkflow,
}: Pick<
  ResultWorkspaceProps,
  | 'canStopJob'
  | 'isStopJobDisabled'
  | 'stopJobButtonTitle'
  | 'isCancelJobPending'
  | 'onStopWorkflow'
>) {
  const { t } = useOptionalLanguage();

  return (
    <div className="flex items-center justify-between gap-2 border-b px-3 py-1.5 max-sm:flex-col max-sm:items-start max-md:px-2 max-md:py-1">
      <CardTitle className="flex min-w-0 items-center gap-2 text-sm max-md:text-xs">
        <Eye className="h-4 w-4 text-primary max-md:h-3 max-md:w-3" />
        <span className="inline max-sm:hidden">{t('simulation2.resultWorkspace.title')}</span>
        <span className="hidden max-sm:inline">{t('simulation2.resultWorkspace.shortTitle')}</span>
      </CardTitle>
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
            <span className="text-xs max-md:text-[10px]">{t('simulation2.resultWorkspace.stop')}</span>
          </Button>
        )}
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
  viewerChromePortalElement,
  preferExternalTools = false,
  showViewerChrome = true,
  fillContainer = false,
}: {
  resultId: string | null;
  fieldName: string | null;
  fieldsAvailable: string[];
  onFieldChange: (field: string | null) => void;
  toolsPortalElement?: HTMLElement | null;
  viewerChromePortalElement?: HTMLElement | null;
  preferExternalTools?: boolean;
  showViewerChrome?: boolean;
  fillContainer?: boolean;
}) {
  const { t } = useOptionalLanguage();

  if (!resultId || !fieldName) {
    return (
      <div className={cn(
        'flex w-full items-center justify-center bg-muted/20 text-xs text-muted-foreground',
        fillContainer ? 'h-full min-h-0' : 'h-[420px]',
      )}>
        {t('simulation2.resultWorkspace.selectVisualizableField')}
      </div>
    );
  }

  return (
    <VtkResultViewer
      resultId={resultId}
      fieldName={fieldName}
      fieldsAvailable={fieldsAvailable}
      onFieldChange={onFieldChange}
      preferExternalTools={preferExternalTools}
      toolsPortalElement={toolsPortalElement}
      viewerChromePortalElement={viewerChromePortalElement}
      showViewerChrome={showViewerChrome}
      fillContainer={fillContainer}
    />
  );
}

function isHandledSplitKey(event: React.KeyboardEvent<HTMLButtonElement>) {
  return [
    'ArrowLeft',
    'ArrowRight',
    'ArrowUp',
    'ArrowDown',
    'Home',
    'End',
  ].includes(event.key);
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
  fieldsAvailable,
  visualizationSplitMode = 'single',
  visualizationPaneFields = [],
  selectedVisualizationPane = 0,
  onSelectedVisualizationPaneChange,
}: ResultWorkspaceProps) {
  const { t } = useOptionalLanguage();
  const splitContainerRef = useRef<HTMLDivElement | null>(null);
  const stopResizeRef = useRef<(() => void) | null>(null);
  const [splitColumnPercent, setSplitColumnPercent] = useState(50);
  const [splitRowPercent, setSplitRowPercent] = useState(50);
  const [visualizationChromePortalElement, setVisualizationChromePortalElement] = useState<HTMLDivElement | null>(null);
  const headerProps = {
    canStopJob,
    isStopJobDisabled,
    stopJobButtonTitle,
    isCancelJobPending,
    onStopWorkflow,
  };

  const shouldShowExplorer = mode !== 'viewer';
  const shouldShowViewer = mode !== 'explorer';
  const paneLabels = getVisualizationPaneLabels(visualizationSplitMode, t);
  const selectedPaneIndex = clampVisualizationPaneIndex(
    visualizationSplitMode,
    selectedVisualizationPane,
  );
  const isSplitMode = visualizationSplitMode !== 'single';

  useEffect(() => {
    if (selectedPaneIndex !== selectedVisualizationPane) {
      onSelectedVisualizationPaneChange?.(selectedPaneIndex);
    }
  }, [
    onSelectedVisualizationPaneChange,
    selectedPaneIndex,
    selectedVisualizationPane,
  ]);

  const selectVisualizationPane = useCallback((paneIndex: number) => {
    const nextPaneIndex = clampVisualizationPaneIndex(visualizationSplitMode, paneIndex);
    onSelectedVisualizationPaneChange?.(nextPaneIndex);
  }, [onSelectedVisualizationPaneChange, visualizationSplitMode]);

  useEffect(() => () => {
    stopResizeRef.current?.();
  }, []);

  const beginColumnResize = useCallback((event: React.PointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    const container = splitContainerRef.current;
    if (!container) return;

    stopResizeRef.current?.();
    let isResizing = true;
    const handleMove = (moveEvent: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0) return;
      const nextPercent = ((moveEvent.clientX - rect.left) / rect.width) * 100;
      setSplitColumnPercent(clampSplitPercent(nextPercent));
    };
    const stopResize = () => {
      if (!isResizing) return;
      isResizing = false;
      document.removeEventListener('pointermove', handleMove);
      document.removeEventListener('pointerup', stopResize);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      if (stopResizeRef.current === stopResize) {
        stopResizeRef.current = null;
      }
    };

    stopResizeRef.current = stopResize;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    document.addEventListener('pointermove', handleMove);
    document.addEventListener('pointerup', stopResize, { once: true });
    handleMove(event.nativeEvent);
  }, []);

  const beginRowResize = useCallback((event: React.PointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    const container = splitContainerRef.current;
    if (!container) return;

    stopResizeRef.current?.();
    let isResizing = true;
    const handleMove = (moveEvent: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (rect.height <= 0) return;
      const nextPercent = ((moveEvent.clientY - rect.top) / rect.height) * 100;
      setSplitRowPercent(clampSplitPercent(nextPercent));
    };
    const stopResize = () => {
      if (!isResizing) return;
      isResizing = false;
      document.removeEventListener('pointermove', handleMove);
      document.removeEventListener('pointerup', stopResize);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      if (stopResizeRef.current === stopResize) {
        stopResizeRef.current = null;
      }
    };

    stopResizeRef.current = stopResize;
    document.body.style.cursor = 'row-resize';
    document.body.style.userSelect = 'none';
    document.addEventListener('pointermove', handleMove);
    document.addEventListener('pointerup', stopResize, { once: true });
    handleMove(event.nativeEvent);
  }, []);

  const handleColumnHandleKeyDown = useCallback((event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (!isHandledSplitKey(event)) return;
    event.preventDefault();
    if (event.key === 'Home') {
      setSplitColumnPercent(20);
      return;
    }
    if (event.key === 'End') {
      setSplitColumnPercent(80);
      return;
    }
    const delta = event.key === 'ArrowLeft' ? -5 : event.key === 'ArrowRight' ? 5 : 0;
    if (delta !== 0) {
      setSplitColumnPercent(percent => clampSplitPercent(percent + delta));
    }
  }, []);

  const handleRowHandleKeyDown = useCallback((event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (!isHandledSplitKey(event)) return;
    event.preventDefault();
    if (event.key === 'Home') {
      setSplitRowPercent(20);
      return;
    }
    if (event.key === 'End') {
      setSplitRowPercent(80);
      return;
    }
    const delta = event.key === 'ArrowUp' ? -5 : event.key === 'ArrowDown' ? 5 : 0;
    if (delta !== 0) {
      setSplitRowPercent(percent => clampSplitPercent(percent + delta));
    }
  }, []);

  const renderViewerPane = (paneIndex: number) => {
    const paneLabel = paneLabels[paneIndex] ?? `Pane ${paneIndex + 1}`;
    const isSelected = selectedPaneIndex === paneIndex;
    const paneFieldName = visualizationPaneFields[paneIndex] ?? selectedResultField;

    return (
      <div
        key={paneIndex}
        role="group"
        aria-label={`${paneLabel} ${t('simulation2.resultWorkspace.visualizationPane')}`}
        aria-current={isSelected ? 'true' : undefined}
        className={cn(
          'relative h-full min-h-0 overflow-hidden border border-transparent bg-background',
          isSplitMode && isSelected && 'z-10',
        )}
        onPointerDownCapture={() => selectVisualizationPane(paneIndex)}
        onFocusCapture={() => selectVisualizationPane(paneIndex)}
      >
        <ViewerBody
          resultId={visualizationResultId}
          fieldName={paneFieldName}
          fieldsAvailable={fieldsAvailable}
          onFieldChange={field => {
            selectVisualizationPane(paneIndex);
            onSelectedResultFieldChange(field);
          }}
          preferExternalTools={isSelected ? preferExternalVisualizationTools : true}
          toolsPortalElement={isSelected ? visualizationToolsPortalElement : null}
          viewerChromePortalElement={isSelected && isSplitMode ? visualizationChromePortalElement : undefined}
          showViewerChrome={!isSplitMode || isSelected}
          fillContainer={isSplitMode}
        />
        {isSplitMode && isSelected && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-30 border-[5px] border-blue-500"
          />
        )}
      </div>
    );
  };

  const splitHandleClass = 'relative z-20 rounded-none border-0 bg-slate-200/80 p-0 outline-none transition-colors hover:bg-yellow-200 focus-visible:bg-yellow-200 focus-visible:ring-2 focus-visible:ring-yellow-300';

  const viewerContent = (() => {
    if (visualizationSplitMode === 'single') {
      return (
        <div className="h-full min-h-0">
          {renderViewerPane(0)}
        </div>
      );
    }

    if (visualizationSplitMode === 'split-2') {
      return (
        <div
          ref={splitContainerRef}
          className="grid h-full min-h-0 w-full overflow-hidden"
          style={{
            gridTemplateColumns: `${splitColumnPercent}% ${SPLIT_HANDLE_SIZE_PX}px minmax(0, 1fr)`,
          }}
        >
          <div className="min-h-0 overflow-hidden">{renderViewerPane(0)}</div>
          <button
            type="button"
            className={cn(splitHandleClass, 'cursor-col-resize')}
            aria-label={t('simulation2.resultWorkspace.resizeSplitTwo')}
            aria-orientation="vertical"
            role="separator"
            onPointerDown={beginColumnResize}
            onKeyDown={handleColumnHandleKeyDown}
          />
          <div className="min-h-0 overflow-hidden">{renderViewerPane(1)}</div>
        </div>
      );
    }

    return (
      <div
        ref={splitContainerRef}
        className="grid h-full min-h-0 w-full overflow-hidden"
        style={{
          gridTemplateColumns: `${splitColumnPercent}% ${SPLIT_HANDLE_SIZE_PX}px minmax(0, 1fr)`,
          gridTemplateRows: `${splitRowPercent}% ${SPLIT_HANDLE_SIZE_PX}px minmax(0, 1fr)`,
        }}
      >
        <div className="min-h-0 overflow-hidden" style={{ gridColumn: 1, gridRow: 1 }}>
          {renderViewerPane(0)}
        </div>
        <button
          type="button"
          className={cn(splitHandleClass, 'cursor-col-resize')}
          style={{ gridColumn: 2, gridRow: '1 / 4' }}
          aria-label={t('simulation2.resultWorkspace.resizeSplitFourColumns')}
          aria-orientation="vertical"
          role="separator"
          onPointerDown={beginColumnResize}
          onKeyDown={handleColumnHandleKeyDown}
        />
        <div className="min-h-0 overflow-hidden" style={{ gridColumn: 3, gridRow: 1 }}>
          {renderViewerPane(1)}
        </div>
        <button
          type="button"
          className={cn(splitHandleClass, 'cursor-row-resize')}
          style={{ gridColumn: '1 / 4', gridRow: 2 }}
          aria-label={t('simulation2.resultWorkspace.resizeSplitFourRows')}
          aria-orientation="horizontal"
          role="separator"
          onPointerDown={beginRowResize}
          onKeyDown={handleRowHandleKeyDown}
        />
        <div className="min-h-0 overflow-hidden" style={{ gridColumn: 1, gridRow: 3 }}>
          {renderViewerPane(2)}
        </div>
        <div className="min-h-0 overflow-hidden" style={{ gridColumn: 3, gridRow: 3 }}>
          {renderViewerPane(3)}
        </div>
      </div>
    );
  })();

  return (
    <div className={className}>
      {shouldShowExplorer && (
        <ResultExplorerPanel
          resultId={selectedResultSummary?.resultId ?? null}
          initialResult={selectedResultSummary}
          actionsDisabled={actionsDisabled}
          selectedField={selectedResultField}
          visualizationPending={visualizationPending}
          onSelectedFieldChange={onSelectedResultFieldChange}
          onOpenVisualization={onOpenResultVisualization}
        />
      )}

      {shouldShowViewer && showVisualization && (
        <Card className="flex h-full min-h-0 flex-col overflow-hidden">
          <CardHeader className="p-0">
            <ResultWorkspaceHeader {...headerProps} />
          </CardHeader>
          <CardContent className="flex min-h-0 flex-1 flex-col p-0">
            {isSplitMode && (
              <div
                ref={setVisualizationChromePortalElement}
                className="sticky top-0 z-30 shrink-0 bg-background"
              />
            )}
            <div className="min-h-0 flex-1">
              {viewerContent}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
