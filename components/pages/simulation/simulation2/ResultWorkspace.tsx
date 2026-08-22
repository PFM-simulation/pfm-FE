'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Eye, Loader2, StopCircle } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { ResultExplorerPanel } from '@/components/simulation/results/ResultExplorerPanel';
import { VtkResultViewer } from '@/components/simulation/viewer/VtkResultViewer';
import {
  DEFAULT_VTK_CACHE_PREFERENCES,
  getVtkCacheMaxMultiplier,
  normalizeVtkCachePreferences,
  type VtkCachePreferences,
} from '@/components/simulation/viewer/vtkCachePreferences';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import {
  clampVisualizationColumnSplitPercent,
  clampVisualizationPaneIndex,
  clampVisualizationRowSplitPercent,
  getVisualizationSplitCapabilities,
  getVisualizationPaneLabels,
  VISUALIZATION_SPLIT_HANDLE_SIZE_PX,
  type VisualizationSplitCapabilities,
  type VisualizationSplitMode,
} from '@/components/simulation/viewer/visualizationSplitLayout';
import type { ResultDetail, ResultSummary } from '@/lib/api/results';
import type { JobStatus } from '@/lib/api/jobs';
import { cn } from '@/lib/utils';

interface ResultWorkspaceProps {
  mode?: 'all' | 'explorer' | 'viewer';
  className?: string;
  preferExternalVisualizationTools?: boolean;
  visualizationToolsPortalElement?: HTMLElement | null;
  visualizationTimestepControlsPortalElement?: HTMLElement | null;
  selectedResultSummary: ResultSummary | null;
  selectedResultDetail?: ResultDetail | null;
  requestResultDetail?: (resultId: string) => Promise<ResultDetail>;
  /** Task 표에 열람 가능한 결과가 하나라도 있는지 — Result Explorer 빈 상태 문구를 구분한다. */
  hasSelectableResults?: boolean;
  actionsDisabled: boolean;
  selectedResultField: string | null;
  visualizationPending: boolean;
  onSelectedResultFieldChange: (field: string | null) => void;
  onSelectedResultDetailChange?: (detail: ResultDetail) => void;
  onOpenResultVisualization: (result: ResultSummary, preferredField?: string | null) => void;
  onFirstTimestepLoaded?: () => void;
  showVisualization: boolean;
  visualizationResultId: string | null;
  visualizationJobStatus: JobStatus | null;
  canStopJob: boolean;
  isStopJobDisabled: boolean;
  stopJobButtonTitle: string;
  isCancelJobPending: boolean;
  onStopWorkflow: () => void | Promise<unknown>;
  fieldsAvailable: string[];
  visualizationSplitMode?: VisualizationSplitMode;
  visualizationPaneFields?: Array<string | null>;
  visualizationPaneTimesteps?: Array<number | null>;
  visualizationPaneFieldOverrides?: Array<string | null>;
  visualizationPaneLoadingLabels?: Array<string | null>;
  selectedVisualizationPane?: number;
  onSelectedVisualizationPaneChange?: (paneIndex: number) => void;
  onVisualizationPaneTimestepChange?: (paneIndex: number, timestep: number | null) => void;
  onVisualizationPaneTimestepRendered?: (
    paneIndex: number,
    fieldName: string | null,
    timestep: number,
  ) => void;
  onVisualizationPaneLoadingError?: (
    paneIndex: number,
    fieldName: string | null,
  ) => void;
  onVisualizationSplitCapabilitiesChange?: (capabilities: VisualizationSplitCapabilities) => void;
  vtkCachePreferences?: VtkCachePreferences;
  onVtkCacheIntervalChange?: (interval: number) => void;
  onVtkCacheMultiplierChange?: (multiplier: number) => void;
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
    <div
      className={cn(
        'flex min-h-11 items-center justify-between gap-2 border-b border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] px-3 py-1.5 max-sm:flex-col max-sm:items-start max-sm:py-2 md:px-4',
        canStopJob
          ? '[@media(max-height:536px)]:min-h-0 [@media(max-height:536px)]:py-0.5'
          : '[@media(max-height:536px)]:hidden',
      )}
    >
      <h2 className="flex min-w-0 items-center gap-2 text-sm font-semibold text-[var(--pfm-text,#132238)] [@media(max-height:536px)]:hidden">
        <Eye className="h-4 w-4 text-[var(--pfm-primary,#07539a)]" />
        <span className="inline max-sm:hidden">{t('simulation2.resultWorkspace.title')}</span>
        <span className="hidden max-sm:inline">{t('simulation2.resultWorkspace.shortTitle')}</span>
      </h2>
      <div className="flex w-auto items-center gap-2 max-sm:w-full max-md:gap-1.5">
        {canStopJob && (
          <Button
            variant="ghost"
            size="sm"
            className="h-9 flex-shrink-0 rounded-[var(--pfm-radius-control,8px)] px-2.5 text-xs text-[var(--pfm-status-danger,#b23b47)] hover:bg-[var(--pfm-status-danger-soft,#fff0f1)] hover:text-[var(--pfm-status-danger,#b23b47)] [@media(pointer:coarse)]:h-11"
            onClick={onStopWorkflow}
            disabled={isStopJobDisabled}
            title={stopJobButtonTitle}
          >
            {isCancelJobPending ? (
              <Loader2 className="mr-1 h-4 w-4 animate-spin max-md:h-3 max-md:w-3 motion-reduce:animate-none" />
            ) : (
              <StopCircle className="mr-1 h-4 w-4 max-md:h-3 max-md:w-3" />
            )}
            <span className="text-xs">{t('simulation2.resultWorkspace.stop')}</span>
          </Button>
        )}
      </div>
    </div>
  );
}

function ViewerBody({
  resultId,
  jobStatus,
  fieldName,
  initialTimestep,
  fieldsAvailable,
  onFieldChange,
  onFirstTimestepLoaded,
  externalLoadingLabel,
  onCurrentTimestepChange,
  onCurrentTimestepRendered,
  onExternalLoadingError,
  toolsPortalElement,
  timestepControlsPortalElement,
  viewerChromePortalElement,
  preferExternalTools = false,
  showViewerChrome = true,
  fillContainer = false,
  cachePreferences,
  cacheMaxMultiplier,
  onCacheIntervalChange,
  onCacheMultiplierChange,
}: {
  resultId: string | null;
  jobStatus: JobStatus | null;
  fieldName: string | null;
  initialTimestep?: number | null;
  fieldsAvailable: string[];
  onFieldChange: (field: string | null) => void;
  toolsPortalElement?: HTMLElement | null;
  timestepControlsPortalElement?: HTMLElement | null;
  viewerChromePortalElement?: HTMLElement | null;
  preferExternalTools?: boolean;
  showViewerChrome?: boolean;
  fillContainer?: boolean;
  cachePreferences: VtkCachePreferences;
  cacheMaxMultiplier: number;
  onCacheIntervalChange: (interval: number) => void;
  onCacheMultiplierChange: (multiplier: number) => void;
  onFirstTimestepLoaded?: () => void;
  externalLoadingLabel?: string | null;
  onCurrentTimestepChange?: (timestep: number | null) => void;
  onCurrentTimestepRendered?: (timestep: number) => void;
  onExternalLoadingError?: () => void;
}) {
  const { t } = useOptionalLanguage();

  if (!resultId || !fieldName) {
    return (
      <div className={cn(
        'flex w-full items-center justify-center bg-[var(--pfm-surface-inset,#eef3f8)] px-4 text-center text-xs text-[var(--pfm-text-muted,#5d6b7c)]',
        fillContainer ? 'h-full min-h-0' : 'h-[420px]',
      )}>
        {t('simulation2.resultWorkspace.selectVisualizableField')}
      </div>
    );
  }

  return (
    <VtkResultViewer
      resultId={resultId}
      jobStatus={jobStatus}
      fieldName={fieldName}
      initialTimestep={initialTimestep}
      fieldsAvailable={fieldsAvailable}
      onFieldChange={onFieldChange}
      onFirstTimestepLoaded={onFirstTimestepLoaded}
      externalLoadingLabel={externalLoadingLabel}
      onCurrentTimestepChange={onCurrentTimestepChange}
      onCurrentTimestepRendered={onCurrentTimestepRendered}
      onExternalLoadingError={onExternalLoadingError}
      preferExternalTools={preferExternalTools}
      toolsPortalElement={toolsPortalElement}
      timestepControlsPortalElement={timestepControlsPortalElement}
      viewerChromePortalElement={viewerChromePortalElement}
      showViewerChrome={showViewerChrome}
      fillContainer={fillContainer}
      cachePreferences={cachePreferences}
      cacheMaxMultiplier={cacheMaxMultiplier}
      onCacheIntervalChange={onCacheIntervalChange}
      onCacheMultiplierChange={onCacheMultiplierChange}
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
  visualizationTimestepControlsPortalElement = null,
  selectedResultSummary,
  selectedResultDetail = null,
  requestResultDetail,
  hasSelectableResults = false,
  actionsDisabled,
  selectedResultField,
  visualizationPending,
  onSelectedResultFieldChange,
  onSelectedResultDetailChange,
  onOpenResultVisualization,
  onFirstTimestepLoaded,
  showVisualization,
  visualizationResultId,
  visualizationJobStatus,
  canStopJob,
  isStopJobDisabled,
  stopJobButtonTitle,
  isCancelJobPending,
  onStopWorkflow,
  fieldsAvailable,
  visualizationSplitMode = 'single',
  visualizationPaneFields = [],
  visualizationPaneTimesteps = [],
  visualizationPaneFieldOverrides = [],
  visualizationPaneLoadingLabels = [],
  selectedVisualizationPane = 0,
  onSelectedVisualizationPaneChange,
  onVisualizationPaneTimestepChange,
  onVisualizationPaneTimestepRendered,
  onVisualizationPaneLoadingError,
  onVisualizationSplitCapabilitiesChange,
  vtkCachePreferences = DEFAULT_VTK_CACHE_PREFERENCES,
  onVtkCacheIntervalChange = () => undefined,
  onVtkCacheMultiplierChange = () => undefined,
}: ResultWorkspaceProps) {
  const { t } = useOptionalLanguage();
  const splitContainerRef = useRef<HTMLDivElement | null>(null);
  const viewerSurfaceRef = useRef<HTMLDivElement | null>(null);
  const stopResizeRef = useRef<(() => void) | null>(null);
  const lastReportedSplitCapabilitiesRef = useRef<VisualizationSplitCapabilities | null>(null);
  const [splitColumnPercent, setSplitColumnPercent] = useState(50);
  const [splitRowPercent, setSplitRowPercent] = useState(50);
  const [splitSurfaceSize, setSplitSurfaceSize] = useState({ width: 0, height: 0 });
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
  const cacheMaxMultiplier = getVtkCacheMaxMultiplier();
  const effectiveVtkCachePreferences = normalizeVtkCachePreferences(
    vtkCachePreferences,
    cacheMaxMultiplier,
  );

  useEffect(() => {
    if (vtkCachePreferences.multiplier <= cacheMaxMultiplier) return;
    onVtkCacheMultiplierChange(cacheMaxMultiplier);
  }, [
    cacheMaxMultiplier,
    onVtkCacheMultiplierChange,
    vtkCachePreferences.multiplier,
  ]);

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

  useEffect(() => {
    const surface = viewerSurfaceRef.current;
    if (!shouldShowViewer || !showVisualization || !surface) {
      return undefined;
    }

    const reportCapabilities = (width: number, height: number) => {
      if (width <= 0 || height <= 0) return;

      setSplitSurfaceSize(current => (
        current.width === width && current.height === height
          ? current
          : { width, height }
      ));
      setSplitColumnPercent(percent => clampVisualizationColumnSplitPercent(percent, width));
      setSplitRowPercent(percent => clampVisualizationRowSplitPercent(percent, height));
      if (!onVisualizationSplitCapabilitiesChange) return;
      const nextCapabilities = getVisualizationSplitCapabilities(width, height);
      const previousCapabilities = lastReportedSplitCapabilitiesRef.current;
      if (
        previousCapabilities
        && previousCapabilities['split-2'] === nextCapabilities['split-2']
        && previousCapabilities['split-4'] === nextCapabilities['split-4']
      ) {
        return;
      }

      lastReportedSplitCapabilitiesRef.current = nextCapabilities;
      onVisualizationSplitCapabilitiesChange(nextCapabilities);
    };
    const reportSurfaceRect = () => {
      const rect = surface.getBoundingClientRect();
      reportCapabilities(rect.width, rect.height);
    };

    reportSurfaceRect();

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', reportSurfaceRect);
      return () => window.removeEventListener('resize', reportSurfaceRect);
    }

    const observer = new ResizeObserver(entries => {
      const entry = entries[0];
      if (!entry) return;
      reportCapabilities(entry.contentRect.width, entry.contentRect.height);
    });
    observer.observe(surface);

    return () => observer.disconnect();
  }, [
    onVisualizationSplitCapabilitiesChange,
    shouldShowViewer,
    showVisualization,
  ]);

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
      setSplitColumnPercent(clampVisualizationColumnSplitPercent(nextPercent, rect.width));
    };
    const stopResize = () => {
      if (!isResizing) return;
      isResizing = false;
      document.removeEventListener('pointermove', handleMove);
      document.removeEventListener('pointerup', stopResize);
      document.removeEventListener('pointercancel', stopResize);
      window.removeEventListener('blur', stopResize);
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
    document.addEventListener('pointercancel', stopResize, { once: true });
    window.addEventListener('blur', stopResize, { once: true });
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
      setSplitRowPercent(clampVisualizationRowSplitPercent(nextPercent, rect.height));
    };
    const stopResize = () => {
      if (!isResizing) return;
      isResizing = false;
      document.removeEventListener('pointermove', handleMove);
      document.removeEventListener('pointerup', stopResize);
      document.removeEventListener('pointercancel', stopResize);
      window.removeEventListener('blur', stopResize);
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
    document.addEventListener('pointercancel', stopResize, { once: true });
    window.addEventListener('blur', stopResize, { once: true });
    handleMove(event.nativeEvent);
  }, []);

  const handleColumnHandleKeyDown = useCallback((event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (!isHandledSplitKey(event)) return;
    event.preventDefault();
    const containerWidth = splitContainerRef.current?.getBoundingClientRect().width ?? 0;
    if (event.key === 'Home') {
      setSplitColumnPercent(clampVisualizationColumnSplitPercent(0, containerWidth));
      return;
    }
    if (event.key === 'End') {
      setSplitColumnPercent(clampVisualizationColumnSplitPercent(100, containerWidth));
      return;
    }
    const delta = event.key === 'ArrowLeft' ? -5 : event.key === 'ArrowRight' ? 5 : 0;
    if (delta !== 0) {
      setSplitColumnPercent(percent => (
        clampVisualizationColumnSplitPercent(percent + delta, containerWidth)
      ));
    }
  }, []);

  const handleRowHandleKeyDown = useCallback((event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (!isHandledSplitKey(event)) return;
    event.preventDefault();
    const containerHeight = splitContainerRef.current?.getBoundingClientRect().height ?? 0;
    if (event.key === 'Home') {
      setSplitRowPercent(clampVisualizationRowSplitPercent(0, containerHeight));
      return;
    }
    if (event.key === 'End') {
      setSplitRowPercent(clampVisualizationRowSplitPercent(100, containerHeight));
      return;
    }
    const delta = event.key === 'ArrowUp' ? -5 : event.key === 'ArrowDown' ? 5 : 0;
    if (delta !== 0) {
      setSplitRowPercent(percent => (
        clampVisualizationRowSplitPercent(percent + delta, containerHeight)
      ));
    }
  }, []);

  const renderViewerPane = (paneIndex: number) => {
    const paneLabel = paneLabels[paneIndex] ?? `Pane ${paneIndex + 1}`;
    const isSelected = selectedPaneIndex === paneIndex;
    const paneFieldName = visualizationPaneFieldOverrides[paneIndex]
      ?? visualizationPaneFields[paneIndex]
      ?? selectedResultField;

    return (
      <div
        key={paneIndex}
        role="group"
        aria-label={`${paneLabel} ${t('simulation2.resultWorkspace.visualizationPane')}`}
        aria-current={isSelected ? 'true' : undefined}
        tabIndex={isSplitMode ? 0 : -1}
        className={cn(
          'relative h-full min-h-0 overflow-hidden bg-[#060709]',
          isSplitMode && isSelected && 'z-10',
        )}
        onPointerDownCapture={() => selectVisualizationPane(paneIndex)}
        onFocusCapture={() => selectVisualizationPane(paneIndex)}
      >
        <ViewerBody
          resultId={visualizationResultId}
          jobStatus={visualizationJobStatus}
          fieldName={paneFieldName}
          initialTimestep={visualizationPaneTimesteps[paneIndex] ?? null}
          fieldsAvailable={fieldsAvailable}
          onFieldChange={field => {
            selectVisualizationPane(paneIndex);
            onSelectedResultFieldChange(field);
          }}
          preferExternalTools={isSelected ? preferExternalVisualizationTools : true}
          toolsPortalElement={isSelected ? visualizationToolsPortalElement : null}
          timestepControlsPortalElement={isSelected ? visualizationTimestepControlsPortalElement : null}
          viewerChromePortalElement={isSelected && isSplitMode ? visualizationChromePortalElement : undefined}
          onFirstTimestepLoaded={onFirstTimestepLoaded}
          externalLoadingLabel={visualizationPaneLoadingLabels[paneIndex] ?? null}
          onCurrentTimestepChange={timestep => {
            onVisualizationPaneTimestepChange?.(paneIndex, timestep);
          }}
          onCurrentTimestepRendered={timestep => {
            onVisualizationPaneTimestepRendered?.(paneIndex, paneFieldName, timestep);
          }}
          onExternalLoadingError={() => {
            onVisualizationPaneLoadingError?.(paneIndex, paneFieldName);
          }}
          showViewerChrome={!isSplitMode || isSelected}
          fillContainer
          cachePreferences={effectiveVtkCachePreferences}
          cacheMaxMultiplier={cacheMaxMultiplier}
          onCacheIntervalChange={onVtkCacheIntervalChange}
          onCacheMultiplierChange={onVtkCacheMultiplierChange}
        />
        {isSplitMode && (
          <span className="pointer-events-none absolute left-1/2 top-2 z-30 max-w-[calc(100%-5rem)] -translate-x-1/2 truncate rounded-full border border-white/15 bg-slate-950/70 px-2.5 py-1 text-xs font-medium text-white/90 shadow-sm backdrop-blur">
            {paneLabel}
          </span>
        )}
        {isSplitMode && isSelected && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-20 ring-2 ring-inset ring-[var(--pfm-primary,#07539a)]"
          />
        )}
      </div>
    );
  };

  const splitHandleClass = 'relative z-20 touch-none rounded-none border-0 bg-[var(--pfm-border-strong,#becbda)] p-0 outline-none transition-colors motion-reduce:transition-none hover:bg-[var(--pfm-primary,#07539a)] focus-visible:bg-[var(--pfm-primary,#07539a)] focus-visible:ring-2 focus-visible:ring-[var(--pfm-primary,#07539a)]';
  const splitColumnMin = Math.round(clampVisualizationColumnSplitPercent(0, splitSurfaceSize.width));
  const splitColumnMax = Math.round(clampVisualizationColumnSplitPercent(100, splitSurfaceSize.width));
  const splitRowMin = Math.round(clampVisualizationRowSplitPercent(0, splitSurfaceSize.height));
  const splitRowMax = Math.round(clampVisualizationRowSplitPercent(100, splitSurfaceSize.height));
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
            gridTemplateColumns: `${splitColumnPercent}% ${VISUALIZATION_SPLIT_HANDLE_SIZE_PX}px minmax(0, 1fr)`,
          }}
        >
          <div className="min-h-0 overflow-hidden">{renderViewerPane(0)}</div>
          <button
            type="button"
            className={cn(splitHandleClass, "cursor-col-resize after:absolute after:-inset-x-[17px] after:inset-y-0 after:content-['']")}
            aria-label={t('simulation2.resultWorkspace.resizeSplitTwo')}
            aria-orientation="vertical"
            aria-valuemin={splitColumnMin}
            aria-valuemax={splitColumnMax}
            aria-valuenow={Math.round(splitColumnPercent)}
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
          gridTemplateColumns: `${splitColumnPercent}% ${VISUALIZATION_SPLIT_HANDLE_SIZE_PX}px minmax(0, 1fr)`,
          gridTemplateRows: `${splitRowPercent}% ${VISUALIZATION_SPLIT_HANDLE_SIZE_PX}px minmax(0, 1fr)`,
        }}
      >
        <div className="min-h-0 overflow-hidden" style={{ gridColumn: 1, gridRow: 1 }}>
          {renderViewerPane(0)}
        </div>
        <button
          type="button"
          className={cn(splitHandleClass, "cursor-col-resize after:absolute after:-inset-x-[17px] after:inset-y-0 after:content-['']")}
          style={{ gridColumn: 2, gridRow: '1 / 4' }}
          aria-label={t('simulation2.resultWorkspace.resizeSplitFourColumns')}
          aria-orientation="vertical"
          aria-valuemin={splitColumnMin}
          aria-valuemax={splitColumnMax}
          aria-valuenow={Math.round(splitColumnPercent)}
          role="separator"
          onPointerDown={beginColumnResize}
          onKeyDown={handleColumnHandleKeyDown}
        />
        <div className="min-h-0 overflow-hidden" style={{ gridColumn: 3, gridRow: 1 }}>
          {renderViewerPane(1)}
        </div>
        <button
          type="button"
          className={cn(splitHandleClass, "cursor-row-resize after:absolute after:inset-x-0 after:-inset-y-[17px] after:content-['']")}
          style={{ gridColumn: '1 / 4', gridRow: 2 }}
          aria-label={t('simulation2.resultWorkspace.resizeSplitFourRows')}
          aria-orientation="horizontal"
          aria-valuemin={splitRowMin}
          aria-valuemax={splitRowMax}
          aria-valuenow={Math.round(splitRowPercent)}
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
    <div className={cn('min-w-0', className)}>
      {shouldShowExplorer && (
        <ResultExplorerPanel
          resultId={selectedResultSummary?.resultId ?? null}
          initialResult={selectedResultSummary}
          initialDetail={selectedResultDetail}
          requestResultDetail={requestResultDetail}
          hasSelectableResults={hasSelectableResults}
          actionsDisabled={actionsDisabled}
          selectedField={selectedResultField}
          visualizationPending={visualizationPending}
          onSelectedFieldChange={onSelectedResultFieldChange}
          onDetailChange={onSelectedResultDetailChange}
          onOpenVisualization={onOpenResultVisualization}
        />
      )}

      {shouldShowViewer && showVisualization && (
        <section className="flex h-full min-h-0 flex-col overflow-hidden rounded-none border border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)]">
          <ResultWorkspaceHeader {...headerProps} />
          <div className="flex min-h-0 flex-1 flex-col">
            {isSplitMode && (
              <div
                ref={setVisualizationChromePortalElement}
                className="sticky top-0 z-30 shrink-0 bg-[var(--pfm-surface,#fff)]"
              />
            )}
            <div ref={viewerSurfaceRef} className="min-h-0 flex-1">
              {viewerContent}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
