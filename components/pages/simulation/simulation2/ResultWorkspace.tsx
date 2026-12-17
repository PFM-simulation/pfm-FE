'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { usePersistentWorkbenchSize } from '@/components/simulation/workbench/usePersistentWorkbenchSize';
import { Columns2, Grid2X2, Square } from 'lucide-react';

import { useQualityFrameSelection } from '@/components/simulation/archive/RunQualityFrames';
import { RunQualityDialog } from '@/components/simulation/archive/RunQualityDialog';
import type { Assessment } from '@/lib/api/resultQualityAssessments';
import { ResultExplorerPanel } from '@/components/simulation/results/ResultExplorerPanel';
import { VtkPlaybackDialog } from '@/components/simulation/viewer/VtkPlaybackDialog';
import { MobileViewerChoice } from '@/components/simulation/viewer/MobileViewerChoice';
import { useMobileWorkbenchPresentation } from '@/components/simulation/workbench/useMobileWorkbenchPresentation';
import { VtkResultViewer } from '@/components/simulation/viewer/VtkResultViewer';
import type { VtkGridConfiguration } from '@/components/simulation/viewer/vtkGridPlaceholder';
import type { VtkCacheStrategy } from '@/components/simulation/viewer/vtkCachePreferences';
import type {
  VtkGeometryDetail,
  VtkResolvedRenderingBackend,
  VtkRenderResolutionScale,
} from '@/components/simulation/viewer/vtkRenderingPreferences';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  clampVisualizationColumnSplitPercent,
  clampVisualizationPaneIndex,
  clampVisualizationRowSplitPercent,
  DEFAULT_VISUALIZATION_SPLIT_CAPABILITIES,
  getVisualizationSplitCapabilities,
  getVisualizationPaneLabels,
  VISUALIZATION_SPLIT_MODE_OPTIONS,
  VISUALIZATION_SPLIT_HANDLE_SIZE_PX,
  type VisualizationSplitCapabilities,
  type VisualizationSplitMode,
} from '@/components/simulation/viewer/visualizationSplitLayout';
import type { ResultDetail, ResultSummary } from '@/lib/api/results';
import type { JobStatus } from '@/lib/api/jobs';
import type { ResultRenderedFrame } from '@/lib/api/resultAnalysis';
import { cn } from '@/lib/utils';

const SPLIT_MODE_ICONS = {
  single: Square,
  'split-2': Columns2,
  'split-4': Grid2X2,
} satisfies Record<VisualizationSplitMode, typeof Square>;

interface VisualizationTimestepCatalogSnapshot {
  resultId: string;
  fieldName: string;
  timesteps: number[];
}

function areTimestepCatalogsEqual(left: number[], right: number[]): boolean {
  return left.length === right.length
    && left.every((timestep, index) => timestep === right[index]);
}

interface ResultWorkspaceProps {
  sessionId?: string | null;
  openSelectedQualityViewer?: () => void;
  getQualityFrames?: () => ResultRenderedFrame[];
  onPrepareQualityDraft?: (report: Assessment) => boolean;
  mode?: 'all' | 'explorer' | 'viewer';
  className?: string;
  preferExternalVisualizationTools?: boolean;
  visualizationToolsPortalElement?: HTMLElement | null;
  visualizationStatusPortalElement?: HTMLElement | null;
  visualizationToolbarStartContent?: React.ReactNode;
  /** Canvas UI visibility shared by every pane; toolbar and external sidebars remain available. */
  isViewerUiVisible?: boolean;
  keyboardShortcutsEnabled?: boolean;
  selectedResultSummary: ResultSummary | null;
  runningNodesValue?: string | null;
  selectedResultDetail?: ResultDetail | null;
  requestResultDetail?: (resultId: string) => Promise<ResultDetail>;
  /** Task 표에 열람 가능한 결과가 하나라도 있는지 — Result Explorer 빈 상태 문구를 구분한다. */
  hasSelectableResults?: boolean;
  selectedResultField: string | null;
  initialGrid?: VtkGridConfiguration | null;
  onSelectedResultFieldChange: (field: string | null) => void;
  onSelectedResultDetailChange?: (detail: ResultDetail) => void;
  onFirstTimestepLoaded?: () => void;
  showVisualization: boolean;
  visualizationResultId: string | null;
  visualizationJobStatus: JobStatus | null;
  visualizationJobId?: string | null;
  visualizationCacheStrategy?: VtkCacheStrategy;
  visualizationGeometryDetail?: VtkGeometryDetail;
  visualizationRenderingBackend?: VtkResolvedRenderingBackend;
  visualizationRenderResolutionScale?: VtkRenderResolutionScale;
  fieldsAvailable: string[];
  visualizationSplitMode?: VisualizationSplitMode;
  visualizationSplitCapabilities?: VisualizationSplitCapabilities;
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
  onVisualizationPaneRenderedFrameChange?: (paneIndex: number, frame: ResultRenderedFrame | null) => void;
  onVisualizationPaneLoadingError?: (
    paneIndex: number,
    fieldName: string | null,
  ) => void;
  onVisualizationSplitModeChange?: (mode: VisualizationSplitMode) => void;
  onVisualizationSplitCapabilitiesChange?: (capabilities: VisualizationSplitCapabilities) => void;
}

function VisualizationSplitModeToolbarSelect({
  mode,
  capabilities,
  onModeChange,
}: {
  mode: VisualizationSplitMode;
  capabilities: VisualizationSplitCapabilities;
  onModeChange: (mode: VisualizationSplitMode) => void;
}) {
  const { t } = useOptionalLanguage();
  const selectedOption = VISUALIZATION_SPLIT_MODE_OPTIONS.find(option => option.value === mode)
    ?? VISUALIZATION_SPLIT_MODE_OPTIONS[0];
  const SelectedIcon = SPLIT_MODE_ICONS[selectedOption.value];
  const isMobile = useMobileWorkbenchPresentation();

  if (isMobile) {
    return <MobileViewerChoice label={t('simulation2.context.splitMode')} icon={<SelectedIcon aria-hidden="true" />}
      value={mode} options={VISUALIZATION_SPLIT_MODE_OPTIONS.map(option => ({
        value: option.value,
        label: capabilities[option.value] ? t(option.labelKey) : `${t(option.labelKey)} · ${t('simulation2.context.splitUnavailable')}`,
        disabled: !capabilities[option.value],
      }))} onValueChange={value => onModeChange(value as VisualizationSplitMode)} />;
  }

  return (
    <Select
      name="visualizationSplitMode"
      value={mode}
      onValueChange={value => onModeChange(value as VisualizationSplitMode)}
    >
      <SelectTrigger
        className="h-9 w-24 shrink-0 rounded-[var(--pfm-radius-control,8px)] px-2 text-xs max-sm:h-11 [@media(pointer:coarse)]:h-11"
        title={t('simulation2.context.splitMode')}
        aria-label={t('simulation2.context.splitMode')}
      >
        <SelectValue>
          <span className="flex min-w-0 items-center gap-1.5">
            <SelectedIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{t(selectedOption.labelKey)}</span>
          </span>
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {VISUALIZATION_SPLIT_MODE_OPTIONS.map(option => {
          const Icon = SPLIT_MODE_ICONS[option.value];
          const optionLabel = t(option.labelKey);
          const isAvailable = capabilities[option.value];
          const optionTitle = isAvailable
            ? t(option.titleKey)
            : `${t(option.titleKey)}. ${t('simulation2.context.splitUnavailable')}`;

          return (
            <SelectItem
              key={option.value}
              value={option.value}
              disabled={!isAvailable}
              textValue={optionLabel}
              aria-label={optionTitle}
            >
              <span className="flex items-center gap-2">
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{optionLabel}</span>
              </span>
            </SelectItem>
          );
        })}
      </SelectContent>
    </Select>
  );
}

function ViewerBody({
  sessionId,
  resultId,
  showThicknessShortcut,
  jobId,
  jobStatus,
  fieldName,
  initialGrid,
  initialTimestep,
  cacheStrategy,
  geometryDetail,
  renderingBackend,
  renderResolutionScale,
  fieldsAvailable,
  onFieldChange,
  onFirstTimestepLoaded,
  externalLoadingLabel,
  onCurrentTimestepChange,
  onCurrentTimestepRendered,
  onRenderedFrameChange,
  onTimestepCatalogChange,
  onExternalLoadingError,
  toolsPortalElement,
  statusPortalElement,
  viewerChromePortalElement,
  toolbarStartContent,
  preferExternalTools = false,
  showViewerChrome = true,
  keyboardShortcutsEnabled = false,
  isViewerUiVisible = true,
  fillContainer = false,
}: {
  sessionId?: string | null;
  resultId: string | null;
  showThicknessShortcut: boolean;
  jobId?: string | null;
  jobStatus: JobStatus | null;
  fieldName: string | null;
  initialGrid?: VtkGridConfiguration | null;
  initialTimestep?: number | null;
  cacheStrategy?: VtkCacheStrategy;
  geometryDetail?: VtkGeometryDetail;
  renderingBackend?: VtkResolvedRenderingBackend;
  renderResolutionScale?: VtkRenderResolutionScale;
  fieldsAvailable: string[];
  onFieldChange: (field: string | null) => void;
  toolsPortalElement?: HTMLElement | null;
  statusPortalElement?: HTMLElement | null;
  viewerChromePortalElement?: HTMLElement | null;
  toolbarStartContent?: React.ReactNode;
  preferExternalTools?: boolean;
  showViewerChrome?: boolean;
  keyboardShortcutsEnabled?: boolean;
  isViewerUiVisible?: boolean;
  fillContainer?: boolean;
  onFirstTimestepLoaded?: () => void;
  externalLoadingLabel?: string | null;
  onCurrentTimestepChange?: (timestep: number | null) => void;
  onCurrentTimestepRendered?: (timestep: number) => void;
  onRenderedFrameChange?: (frame: ResultRenderedFrame | null) => void;
  onTimestepCatalogChange?: (timesteps: number[]) => void;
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
      sessionId={sessionId}
      resultId={resultId}
      showThicknessShortcut={showThicknessShortcut}
      jobId={jobId}
      jobStatus={jobStatus}
      fieldName={fieldName}
      initialGrid={initialGrid}
      initialTimestep={initialTimestep}
      cacheStrategy={cacheStrategy}
      geometryDetail={geometryDetail}
      renderingBackend={renderingBackend}
      renderResolutionScale={renderResolutionScale}
      fieldsAvailable={fieldsAvailable}
      onFieldChange={onFieldChange}
      onFirstTimestepLoaded={onFirstTimestepLoaded}
      externalLoadingLabel={externalLoadingLabel}
      onCurrentTimestepChange={onCurrentTimestepChange}
      onCurrentTimestepRendered={onCurrentTimestepRendered}
      onRenderedFrameChange={onRenderedFrameChange}
      onTimestepCatalogChange={onTimestepCatalogChange}
      onExternalLoadingError={onExternalLoadingError}
      preferExternalTools={preferExternalTools}
      toolsPortalElement={toolsPortalElement}
      statusPortalElement={statusPortalElement}
      viewerChromePortalElement={viewerChromePortalElement}
      toolbarStartContent={toolbarStartContent}
      showViewerChrome={showViewerChrome}
      keyboardShortcutsEnabled={keyboardShortcutsEnabled}
      isViewerUiVisible={isViewerUiVisible}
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
  sessionId = null,
  mode = 'all',
  getQualityFrames,
  openSelectedQualityViewer,
  onPrepareQualityDraft,
  className = '',
  preferExternalVisualizationTools = false,
  visualizationToolsPortalElement = null,
  visualizationStatusPortalElement = null,
  visualizationToolbarStartContent = null,
  keyboardShortcutsEnabled = false,
  isViewerUiVisible = true,
  selectedResultSummary,
  runningNodesValue = null,
  selectedResultDetail = null,
  requestResultDetail,
  hasSelectableResults = false,
  selectedResultField,
  initialGrid = null,
  onSelectedResultFieldChange,
  onSelectedResultDetailChange,
  onFirstTimestepLoaded,
  showVisualization,
  visualizationResultId,
  visualizationJobStatus,
  visualizationJobId = null,
  visualizationCacheStrategy,
  visualizationGeometryDetail,
  visualizationRenderingBackend,
  visualizationRenderResolutionScale,
  fieldsAvailable,
  visualizationSplitMode = 'single',
  visualizationSplitCapabilities = DEFAULT_VISUALIZATION_SPLIT_CAPABILITIES,
  visualizationPaneFields = [],
  onVisualizationPaneRenderedFrameChange,
  visualizationPaneTimesteps = [],
  visualizationPaneFieldOverrides = [],
  visualizationPaneLoadingLabels = [],
  selectedVisualizationPane = 0,
  onSelectedVisualizationPaneChange,
  onVisualizationPaneTimestepChange,
  onVisualizationPaneTimestepRendered,
  onVisualizationPaneLoadingError,
  onVisualizationSplitModeChange,
  onVisualizationSplitCapabilitiesChange,
}: ResultWorkspaceProps) {
  const { t } = useOptionalLanguage();
  const qualityFrames = useQualityFrameSelection(sessionId, visualizationResultId);
  const splitContainerRef = useRef<HTMLDivElement | null>(null);
  const viewerSurfaceRef = useRef<HTMLDivElement | null>(null);
  const stopResizeRef = useRef<(() => void) | null>(null);
  const lastReportedSplitCapabilitiesRef = useRef<VisualizationSplitCapabilities | null>(null);
  const [preferredColumnPercent, setSplitColumnPercent] = usePersistentWorkbenchSize('splitColumnPercent', 50);
  const [preferredRowPercent, setSplitRowPercent] = usePersistentWorkbenchSize('splitRowPercent', 50);
  const [splitSurfaceSize, setSplitSurfaceSize] = useState({ width: 0, height: 0 });
  const splitColumnPercent = clampVisualizationColumnSplitPercent(preferredColumnPercent, splitSurfaceSize.width);
  const splitRowPercent = clampVisualizationRowSplitPercent(preferredRowPercent, splitSurfaceSize.height);
  const [visualizationChromePortalElement, setVisualizationChromePortalElement] = useState<HTMLDivElement | null>(null);
  const [timestepCatalogsByPane, setTimestepCatalogsByPane] = useState<Record<
    number,
    VisualizationTimestepCatalogSnapshot
  >>({});
  const shouldShowExplorer = mode !== 'viewer';
  const shouldShowViewer = mode !== 'explorer';
  // 결과 전환 중 이전 상세 응답의 출처를 현재 뷰어에 적용하지 않는다.
  const showThicknessShortcut = visualizationJobStatus !== 'imported'
    && ![selectedResultDetail, selectedResultSummary].some(
      result => result?.resultId === visualizationResultId && result.sourceType === 'uploaded',
    );
  const paneLabels = getVisualizationPaneLabels(visualizationSplitMode, t);
  const selectedPaneIndex = clampVisualizationPaneIndex(
    visualizationSplitMode,
    selectedVisualizationPane,
  );
  const isSplitMode = visualizationSplitMode !== 'single';
  const selectedPaneFieldName = visualizationPaneFieldOverrides[selectedPaneIndex]
    ?? visualizationPaneFields[selectedPaneIndex]
    ?? selectedResultField;
  const selectedPaneCatalog = timestepCatalogsByPane[selectedPaneIndex];
  const selectedPaneTimesteps = selectedPaneCatalog
    && selectedPaneCatalog.resultId === visualizationResultId
    && selectedPaneCatalog.fieldName === selectedPaneFieldName
    ? selectedPaneCatalog.timesteps
    : [];
  const playbackToolbarControl = visualizationResultId && selectedPaneFieldName ? (
    <VtkPlaybackDialog
      resultId={visualizationResultId}
      fieldName={selectedPaneFieldName}
      timesteps={selectedPaneTimesteps}
      currentTimestep={visualizationPaneTimesteps[selectedPaneIndex] ?? null}
      initialGrid={initialGrid}
      cacheStrategy={visualizationCacheStrategy}
      geometryDetail={visualizationGeometryDetail}
      renderingBackend={visualizationRenderingBackend}
      renderResolutionScale={visualizationRenderResolutionScale}
      fieldsAvailable={fieldsAvailable}
    />
  ) : null;
  const splitModeToolbarControl = onVisualizationSplitModeChange ? (
    <VisualizationSplitModeToolbarSelect
      mode={visualizationSplitMode}
      capabilities={visualizationSplitCapabilities}
      onModeChange={onVisualizationSplitModeChange}
    />
  ) : null;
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
  }, [setSplitColumnPercent]);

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
  }, [setSplitRowPercent]);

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
  }, [setSplitColumnPercent]);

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
  }, [setSplitRowPercent]);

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
        tabIndex={isSplitMode && isViewerUiVisible ? 0 : -1}
        className={cn(
          'relative h-full min-h-0 overflow-hidden bg-[#060709]',
          isSplitMode && isSelected && 'z-10',
        )}
        onPointerDownCapture={() => selectVisualizationPane(paneIndex)}
        onFocusCapture={() => selectVisualizationPane(paneIndex)}
      >
        <ViewerBody
          sessionId={sessionId}
          resultId={visualizationResultId}
          showThicknessShortcut={showThicknessShortcut}
          jobId={visualizationJobId}
          jobStatus={visualizationJobStatus}
          fieldName={paneFieldName}
          initialGrid={initialGrid}
          initialTimestep={visualizationPaneTimesteps[paneIndex] ?? null}
          cacheStrategy={visualizationCacheStrategy}
          geometryDetail={visualizationGeometryDetail}
          renderingBackend={visualizationRenderingBackend}
          renderResolutionScale={visualizationRenderResolutionScale}
          fieldsAvailable={fieldsAvailable}
          onFieldChange={field => {
            selectVisualizationPane(paneIndex);
            onSelectedResultFieldChange(field);
          }}
          preferExternalTools={isSelected ? preferExternalVisualizationTools : true}
          toolsPortalElement={isSelected ? visualizationToolsPortalElement : null}
          statusPortalElement={isSelected ? visualizationStatusPortalElement : null}
          viewerChromePortalElement={isSelected && isSplitMode ? visualizationChromePortalElement : undefined}
          toolbarStartContent={isSelected ? (
            <>
              {visualizationToolbarStartContent}
              {sessionId && visualizationResultId && <RunQualityDialog key={sessionId + visualizationResultId} sessionId={sessionId} resultId={visualizationResultId} getFrames={getQualityFrames} frameSelection={qualityFrames} prepareDraft={onPrepareQualityDraft} compact/>}
              {playbackToolbarControl}
              {splitModeToolbarControl}
            </>
          ) : null}
          onFirstTimestepLoaded={onFirstTimestepLoaded}
          externalLoadingLabel={visualizationPaneLoadingLabels[paneIndex] ?? null}
          onCurrentTimestepChange={timestep => {
            onVisualizationPaneTimestepChange?.(paneIndex, timestep);
          }}
          onCurrentTimestepRendered={timestep => {
            onVisualizationPaneTimestepRendered?.(paneIndex, paneFieldName, timestep);
          }}
          onRenderedFrameChange={frame => onVisualizationPaneRenderedFrameChange?.(paneIndex, frame)}
          onTimestepCatalogChange={timesteps => {
            if (!visualizationResultId || !paneFieldName) return;

            setTimestepCatalogsByPane(previous => {
              const current = previous[paneIndex];
              if (
                current?.resultId === visualizationResultId
                && current.fieldName === paneFieldName
                && areTimestepCatalogsEqual(current.timesteps, timesteps)
              ) return previous;

              return {
                ...previous,
                [paneIndex]: {
                  resultId: visualizationResultId,
                  fieldName: paneFieldName,
                  timesteps: [...timesteps],
                },
              };
            });
          }}
          onExternalLoadingError={() => {
            onVisualizationPaneLoadingError?.(paneIndex, paneFieldName);
          }}
          showViewerChrome={!isSplitMode || isSelected}
          keyboardShortcutsEnabled={keyboardShortcutsEnabled && isSelected}
          isViewerUiVisible={isViewerUiVisible}
          fillContainer
        />
        {isSplitMode && isViewerUiVisible && (
          <span className="pointer-events-none absolute left-1/2 top-2 z-30 max-w-[calc(100%-5rem)] -translate-x-1/2 truncate rounded-full border border-white/15 bg-slate-950/70 px-2.5 py-1 text-xs font-medium text-white/90 shadow-sm backdrop-blur">
            {paneLabel}
          </span>
        )}
        {isSplitMode && isSelected && isViewerUiVisible && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-20 ring-2 ring-inset ring-[var(--pfm-primary,#07539a)]"
          />
        )}
      </div>
    );
  };

  const splitHandleClass = cn(
    'relative z-20 touch-none rounded-none border-0 bg-[var(--pfm-border-strong,#becbda)] p-0 outline-none transition-colors motion-reduce:transition-none hover:bg-[var(--pfm-primary,#07539a)] focus-visible:bg-[var(--pfm-primary,#07539a)] focus-visible:ring-2 focus-visible:ring-[var(--pfm-primary,#07539a)]',
    !isViewerUiVisible && 'invisible pointer-events-none',
  );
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
      {shouldShowExplorer && sessionId && selectedResultSummary?.resultId && (
        <RunQualityDialog key={sessionId + selectedResultSummary.resultId} sessionId={sessionId} resultId={selectedResultSummary.resultId} openViewer={openSelectedQualityViewer}/>
      )}
      {shouldShowExplorer && (
        <ResultExplorerPanel
          resultId={selectedResultSummary?.resultId ?? null}
          runningNodesValue={runningNodesValue}
          initialResult={selectedResultSummary}
          initialDetail={selectedResultDetail}
          requestResultDetail={requestResultDetail}
          hasSelectableResults={hasSelectableResults}
          selectedField={selectedResultField}
          onSelectedFieldChange={onSelectedResultFieldChange}
          onDetailChange={onSelectedResultDetailChange}
        />
      )}

      {shouldShowViewer && showVisualization && (
        <section className="flex h-full min-h-0 flex-col overflow-hidden rounded-none border border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)]">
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
