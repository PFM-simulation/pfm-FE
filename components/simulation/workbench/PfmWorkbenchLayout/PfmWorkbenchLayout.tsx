'use client';

import type { CSSProperties, KeyboardEvent, PointerEvent, ReactNode } from 'react';
import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronsLeft,
  ChevronsRight,
  GripVertical,
  House,
  MessagesSquare,
} from 'lucide-react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import { useApplyCssVariables } from '@/hooks/useCssVariables';
import { cn } from '@/lib/utils';
import { MobileWorkbenchToolbarMenu } from '../MobileWorkbenchToolbarMenu';
import { useMobileWorkbenchPresentation } from '../useMobileWorkbenchPresentation';
import { useOptionalUIPreferences, WorkbenchSettingsContext } from '../useWorkbenchSettings';
import styles from './PfmWorkbenchLayout.module.css';
import { readWorkbenchSize, writeWorkbenchSize } from '../workbenchLayoutStorage';
import { DEFAULT_UI_PREFERENCES } from '../preferences/uiPreferences';
import {
  readWorkbenchDisclosurePreference,
  WORKBENCH_DISCLOSURE_KEYS,
  writeWorkbenchDisclosurePreference,
} from '../workbenchPreferencesStorage';

interface PfmWorkbenchLayoutProps {
  sidebarSelectionSignal?: number;
  disclosurePersistenceEnabled?: boolean;
  idPrefix?: string;
  sidebarEdgeRevealEnabled: boolean;
  contextPanelEnabled: boolean;
  toolbarActions: ReactNode;
  sidebar: ReactNode;
  contextPanel: ReactNode;
  children: (slots: {
    navigationLeadingAction: ReactNode;
    navigationTrailingActions: ReactNode;
    isWorkbenchFullscreen: boolean;
    onToggleWorkbenchFullscreen: () => Promise<void>;
  }) => ReactNode;
}

type WorkbenchResizablePanel = 'sidebar' | 'context';

interface CompactSidebarToggleAnchor {
  insetInlineStart: number;
  insetBlockStart: number;
  width: number;
  height: number;
}

const DEFAULT_SIDEBAR_WIDTH = 336;
const MIN_SIDEBAR_WIDTH = 240;
const MAX_SIDEBAR_WIDTH = 512;
const DEFAULT_CONTEXT_WIDTH = 330;
const MIN_CONTEXT_WIDTH = 260;
const WORKBENCH_MAIN_MIN_WIDTH = 420;
// VS Code SplitView keeps a snap view at M, then toggles it at floor(M / 2) raw drag intent.
const WORKBENCH_MAIN_SNAP_THRESHOLD = Math.floor(WORKBENCH_MAIN_MIN_WIDTH / 2);
const WORKBENCH_RESIZE_HANDLE_WIDTH = 8;
const WORKBENCH_PANEL_WIDTH_KEYBOARD_STEP = 24;
const COMPACT_WORKBENCH_WIDTH = 1280;
const COMPACT_WORKBENCH_MEDIA_QUERY = `(max-width: ${COMPACT_WORKBENCH_WIDTH - 1}px)`;
const WORKSPACE_HOVER_MEDIA_QUERY = '(any-hover: hover) and (any-pointer: fine)';

function getGlobalHeaderBoundary(): HTMLElement | null {
  const siteHeader = document.querySelector<HTMLElement>('[data-site-header="true"]');
  if (siteHeader) return siteHeader;

  const primaryHeader = document.querySelector<HTMLElement>('[data-pfm-global-header-primary="true"]')
    ?? document.querySelector<HTMLElement>('body > header > div:first-child');
  return primaryHeader?.closest<HTMLElement>('header') ?? primaryHeader;
}

function getDrawerViewportTop(headerBoundary: HTMLElement): number {
  return Math.max(0, Math.min(window.innerHeight, Math.ceil(headerBoundary.getBoundingClientRect().bottom)));
}

function clampPanelWidth(width: number, minWidth: number, maxWidth: number): number {
  return Math.min(Math.max(width, minWidth), Math.max(minWidth, maxWidth));
}

function getFocusableElements(container: HTMLElement | null): HTMLElement[] {
  if (!container) return [];

  return Array.from(container.querySelectorAll<HTMLElement>([
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])',
  ].join(','))).filter(element => (
    !element.hidden
    && element.getAttribute('aria-hidden') !== 'true'
    && !element.closest('[hidden], [aria-hidden="true"]')
  ));
}

function getGridTemplateColumns(
  isContextOpen: boolean,
  contextWidth: number,
  isMainStageSnapped: boolean,
) {
  const columns: string[] = [];

  columns.push(isMainStageSnapped ? '0px' : `minmax(${WORKBENCH_MAIN_MIN_WIDTH}px,1fr)`);

  if (isContextOpen) {
    columns.push(`${WORKBENCH_RESIZE_HANDLE_WIDTH}px`, `${contextWidth}px`);
  }

  return columns.join(' ');
}

export function PfmWorkbenchLayout({
  sidebarSelectionSignal = 0,
  disclosurePersistenceEnabled = true,
  idPrefix = 'pfm-workbench',
  sidebarEdgeRevealEnabled,
  contextPanelEnabled,
  toolbarActions,
  sidebar,
  contextPanel,
  children,
}: PfmWorkbenchLayoutProps) {
  const { t } = useOptionalLanguage();
  const uiPreferences = useOptionalUIPreferences();
  const isMobilePresentation = useMobileWorkbenchPresentation() === true;
  const workbenchGridRef = useRef<HTMLDivElement | null>(null);
  const workbenchSectionRef = useRef<HTMLElement | null>(null);
  const mainStageRef = useRef<HTMLElement | null>(null);
  const sidebarTriggerRef = useRef<HTMLButtonElement | null>(null);
  const contextTriggerRef = useRef<HTMLButtonElement | null>(null);
  const sidebarPanelRef = useRef<HTMLElement | null>(null);
  const contextPanelRef = useRef<HTMLElement | null>(null);
  const sidebarResizeHandleRef = useRef<HTMLButtonElement | null>(null);
  const contextResizeHandleRef = useRef<HTMLButtonElement | null>(null);
  const sidebarCloseRef = useRef<HTMLButtonElement | null>(null);
  const contextCloseRef = useRef<HTMLButtonElement | null>(null);
  const previousIsCompactLayoutRef = useRef<boolean | null>(null);
  const previousSidebarOpenRef = useRef(false);
  const previousContextOpenRef = useRef(false);
  const previousContextPanelEnabledRef = useRef(contextPanelEnabled);
  const contextOpenBeforeDisabledRef = useRef(true);
  const previousSidebarSelectionSignalRef = useRef(sidebarSelectionSignal);
  const focusWorkspaceAfterSidebarSelectionRef = useRef(false);
  const contextWidthRef = useRef(DEFAULT_CONTEXT_WIDTH);
  const mainStageSnapOwnerRef = useRef<WorkbenchResizablePanel | null>(null);
  const panelResizeDragRef = useRef<{
    panel: WorkbenchResizablePanel;
    pointerId: number;
    startX: number;
    startWidth: number;
    startOtherWidth: number;
    startMainStageWidth: number;
    startMainStageSnapOwner: WorkbenchResizablePanel | null;
    visiblePanelWidthLimit: number;
    snappedPanelWidthLimit: number;
  } | null>(null);
  const sidebarOverlayResizeDragRef = useRef<{
    pointerId: number;
    startX: number;
    startWidth: number;
  } | null>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isSidebarManuallyOpened, setIsSidebarManuallyOpened] = useState(false);
  const [isContextOpen, setIsContextOpen] = useState(true);
  const [sidebarWidth, setSidebarWidth] = useState(DEFAULT_SIDEBAR_WIDTH);
  const [contextWidth, setContextWidth] = useState(DEFAULT_CONTEXT_WIDTH);
  const [mainStageSnapOwner, setMainStageSnapOwner] = useState<WorkbenchResizablePanel | null>(null);
  const [renderedGridWidth, setRenderedGridWidth] = useState(0);
  const [isCompactLayout, setIsCompactLayout] = useState(false);
  const [supportsWorkspaceHover, setSupportsWorkspaceHover] = useState(false);
  const [isLayoutReady, setIsLayoutReady] = useState(false);
  const [isWorkbenchFullscreen, setIsWorkbenchFullscreen] = useState(false);
  const [compactSidebarToggleAnchor, setCompactSidebarToggleAnchor] = useState<CompactSidebarToggleAnchor | null>(null);
  contextWidthRef.current = contextWidth;
  mainStageSnapOwnerRef.current = mainStageSnapOwner;
  const isContextPanelOpen = contextPanelEnabled && isContextOpen;
  const isSidebarModal = isCompactLayout && isSidebarOpen && isSidebarManuallyOpened;
  const isCompactDrawerOpen = isSidebarModal || (isCompactLayout && isContextPanelOpen);
  const isMainStageSnapped = !isCompactLayout
    && mainStageSnapOwner !== null
    && (mainStageSnapOwner !== 'context' || isContextPanelOpen);
  const sidebarPanelId = `${idPrefix}-sidebar`;
  const contextPanelId = `${idPrefix}-context`;
  const preferredWidthsRef = useRef({ sidebar: uiPreferences.sidebarWidth, context: uiPreferences.rightPanelWidth });
  const settingsController = useContext(WorkbenchSettingsContext);
  const settingsReady = settingsController?.isReady ?? true;
  const widthsHydratedRef = useRef(false);
  const useDefaultContextRatioRef = useRef(true);
  const beforeFullscreenRef = useRef<{ sidebar: boolean; manual: boolean; context: boolean } | null>(null);
  const persistPanelWidth = useCallback((panel: WorkbenchResizablePanel, width: number) => {
    if (panel === 'context') useDefaultContextRatioRef.current = false;
    if (!disclosurePersistenceEnabled) return;
    const scale = Number(getComputedStyle(document.documentElement).getPropertyValue('--ui-scale')) || 1;
    writeWorkbenchSize(panel === 'sidebar' ? 'sidebarWidth' : 'contextWidth', width / scale);
  }, [disclosurePersistenceEnabled]);
  const persistPanelOpen = useCallback((panel: WorkbenchResizablePanel, open: boolean) => {
    if (beforeFullscreenRef.current) {
      if (panel === 'sidebar') {
        beforeFullscreenRef.current.sidebar = open;
        beforeFullscreenRef.current.manual = open;
      } else {
        beforeFullscreenRef.current.context = open;
      }
    }
    if (!disclosurePersistenceEnabled) return;
    const key = panel === 'sidebar'
      ? (isCompactLayout ? WORKBENCH_DISCLOSURE_KEYS.mobileLeftSidebar : WORKBENCH_DISCLOSURE_KEYS.leftSidebar)
      : (isCompactLayout ? WORKBENCH_DISCLOSURE_KEYS.mobileRightSidebar : WORKBENCH_DISCLOSURE_KEYS.rightSidebar);
    writeWorkbenchDisclosurePreference(key, open);
  }, [disclosurePersistenceEnabled, isCompactLayout]);

  useEffect(() => {
    const section = workbenchSectionRef.current;
    const openAnalysisPanel = () => {
      if (!contextPanelEnabled) return;
      setIsContextOpen(true);
      persistPanelOpen('context', true);
      if (isCompactLayout) {
        setIsSidebarOpen(false);
        setIsSidebarManuallyOpened(false);
        persistPanelOpen('sidebar', false);
      }
    };
    section?.addEventListener('pfm-open-analysis', openAnalysisPanel);
    return () => section?.removeEventListener('pfm-open-analysis', openAnalysisPanel);
  }, [contextPanelEnabled, isCompactLayout, persistPanelOpen]);

  useEffect(() => {
    if (!settingsReady) return;
    if (disclosurePersistenceEnabled && widthsHydratedRef.current) {
      if (preferredWidthsRef.current.sidebar !== uiPreferences.sidebarWidth) writeWorkbenchSize('sidebarWidth', uiPreferences.sidebarWidth);
      if (preferredWidthsRef.current.context !== uiPreferences.rightPanelWidth) writeWorkbenchSize('contextWidth', uiPreferences.rightPanelWidth);
    }
    preferredWidthsRef.current = { sidebar: uiPreferences.sidebarWidth, context: uiPreferences.rightPanelWidth };
    widthsHydratedRef.current = true;
    const applyPreferredWidths = () => {
      const scale = Number(getComputedStyle(document.documentElement).getPropertyValue('--ui-scale')) || 1;
      const availableWidth = workbenchGridRef.current?.getBoundingClientRect().width || window.innerWidth;
      const sidebar = (disclosurePersistenceEnabled ? readWorkbenchSize('sidebarWidth') : null) ?? uiPreferences.sidebarWidth;
      const savedContext = disclosurePersistenceEnabled ? readWorkbenchSize('contextWidth') : null;
      useDefaultContextRatioRef.current = savedContext === null
        && uiPreferences.rightPanelWidth === DEFAULT_UI_PREFERENCES.rightPanelWidth;
      // Exclude the resize handle so the two content panels have a true 3:1 ratio.
      const context = useDefaultContextRatioRef.current && availableWidth >= COMPACT_WORKBENCH_WIDTH
        ? (availableWidth - WORKBENCH_RESIZE_HANDLE_WIDTH) / 4 / scale
        : savedContext ?? uiPreferences.rightPanelWidth;
      setSidebarWidth(clampPanelWidth(sidebar * scale, MIN_SIDEBAR_WIDTH, Math.min(MAX_SIDEBAR_WIDTH, availableWidth - 44)));
      const nextContextWidth = clampPanelWidth(context * scale, MIN_CONTEXT_WIDTH, availableWidth - WORKBENCH_MAIN_MIN_WIDTH - WORKBENCH_RESIZE_HANDLE_WIDTH);
      contextWidthRef.current = nextContextWidth;
      setContextWidth(nextContextWidth);
    };
    applyPreferredWidths();
    window.addEventListener('pfm-ui-tokens-changed', applyPreferredWidths);
    return () => window.removeEventListener('pfm-ui-tokens-changed', applyPreferredWidths);
  }, [disclosurePersistenceEnabled, settingsReady, uiPreferences.rightPanelWidth, uiPreferences.sidebarWidth]);

  useEffect(() => {
    const handleFullscreenChange = () => {
      const fullscreen = document.fullscreenElement === workbenchGridRef.current;
      setIsWorkbenchFullscreen(fullscreen);
      const previous = beforeFullscreenRef.current;
      if (!fullscreen && previous) {
        beforeFullscreenRef.current = null;
        setIsSidebarOpen(previous.sidebar);
        setIsSidebarManuallyOpened(previous.manual);
        setIsContextOpen(previous.context);
      }
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  useLayoutEffect(() => {
    if (previousContextPanelEnabledRef.current === contextPanelEnabled) return;
    previousContextPanelEnabledRef.current = contextPanelEnabled;

    if (!contextPanelEnabled) {
      contextOpenBeforeDisabledRef.current = isContextOpen;
      setIsContextOpen(false);
      if (mainStageSnapOwnerRef.current === 'context') setMainStageSnapOwner(null);
      return;
    }

    setIsContextOpen(disclosurePersistenceEnabled
      ? readWorkbenchDisclosurePreference(isCompactLayout ? WORKBENCH_DISCLOSURE_KEYS.mobileRightSidebar : WORKBENCH_DISCLOSURE_KEYS.rightSidebar) ?? (!isCompactLayout && contextOpenBeforeDisabledRef.current)
      : !isCompactLayout && contextOpenBeforeDisabledRef.current);
  }, [contextPanelEnabled, disclosurePersistenceEnabled, isCompactLayout, isContextOpen]);
  const assignSidebarCloseRef = useCallback((node: HTMLButtonElement | null) => {
    sidebarCloseRef.current = node;
    if (node && isSidebarModal && isLayoutReady) node.focus();
  }, [isLayoutReady, isSidebarModal]);
  const assignContextCloseRef = useCallback((node: HTMLButtonElement | null) => {
    contextCloseRef.current = node;
    if (node && isCompactLayout && isLayoutReady && isContextOpen) node.focus();
  }, [isCompactLayout, isContextOpen, isLayoutReady]);

  const captureCompactSidebarToggleAnchor = useCallback(() => {
    const trigger = sidebarTriggerRef.current;
    if (!trigger) return;

    const triggerRect = trigger.getBoundingClientRect();
    const headerBoundary = getGlobalHeaderBoundary();
    const drawerTop = headerBoundary ? getDrawerViewportTop(headerBoundary) : 0;
    const nextAnchor = {
      insetInlineStart: Math.max(0, triggerRect.left),
      insetBlockStart: Math.max(0, triggerRect.top - drawerTop),
      width: triggerRect.width,
      height: triggerRect.height,
    };
    setCompactSidebarToggleAnchor(current => (
      current?.insetInlineStart === nextAnchor.insetInlineStart
      && current.insetBlockStart === nextAnchor.insetBlockStart
      && current.width === nextAnchor.width
      && current.height === nextAnchor.height
        ? current
        : nextAnchor
    ));
  }, []);

  const gridTemplateColumns = useMemo(() => (
    getGridTemplateColumns(
      isContextPanelOpen,
      contextWidth,
      isMainStageSnapped,
    )
  ), [contextWidth, isContextPanelOpen, isMainStageSnapped]);

  const getSidebarOverlayWidthLimit = useCallback(() => {
    const gridWidth = renderedGridWidth
      || workbenchGridRef.current?.getBoundingClientRect().width
      || 0;
    if (gridWidth <= 0) return MAX_SIDEBAR_WIDTH;

    return Math.max(
      MIN_SIDEBAR_WIDTH,
      Math.min(MAX_SIDEBAR_WIDTH, gridWidth - 44),
    );
  }, [renderedGridWidth]);

  const getPanelWidthLimit = useCallback((
    panel: WorkbenchResizablePanel,
    reserveMainStage: boolean,
    otherPanelWidthOverride?: number,
  ) => {
    const gridWidth = renderedGridWidth
      || workbenchGridRef.current?.getBoundingClientRect().width
      || 0;
    if (panel === 'sidebar') return getSidebarOverlayWidthLimit();

    const currentPanelWidth = contextWidth;
    const otherPanelWidth = otherPanelWidthOverride ?? 0;
    const activeHandleCount = Number(isContextOpen);
    const handleWidth = activeHandleCount * WORKBENCH_RESIZE_HANDLE_WIDTH;
    const mainStageWidth = reserveMainStage ? WORKBENCH_MAIN_MIN_WIDTH : 0;
    const availableWidth = gridWidth - otherPanelWidth - handleWidth - mainStageWidth;
    const minWidth = MIN_CONTEXT_WIDTH;

    if (gridWidth <= 0) return Math.max(minWidth, currentPanelWidth);

    return Math.max(minWidth, availableWidth);
  }, [contextWidth, getSidebarOverlayWidthLimit, isContextOpen, renderedGridWidth]);

  const setPanelWidth = useCallback((
    panel: WorkbenchResizablePanel,
    width: number,
    reserveMainStage: boolean,
  ) => {
    if (panel === 'sidebar') {
      const nextWidth = clampPanelWidth(width, MIN_SIDEBAR_WIDTH, getSidebarOverlayWidthLimit());
      setSidebarWidth(nextWidth);
      persistPanelWidth(panel, nextWidth);
      return;
    }

    const nextWidth = clampPanelWidth(width, MIN_CONTEXT_WIDTH, getPanelWidthLimit('context', reserveMainStage));
    setContextWidth(nextWidth);
    persistPanelWidth(panel, nextWidth);
  }, [getPanelWidthLimit, getSidebarOverlayWidthLimit, persistPanelWidth]);

  const updateSidebarOverlayWidth = useCallback((width: number) => {
    const nextWidth = clampPanelWidth(width, MIN_SIDEBAR_WIDTH, getSidebarOverlayWidthLimit());
    setSidebarWidth(nextWidth);
    persistPanelWidth('sidebar', nextWidth);
  }, [getSidebarOverlayWidthLimit, persistPanelWidth]);

  const handleSidebarOverlayResizePointerDown = useCallback((
    event: PointerEvent<HTMLButtonElement>,
  ) => {
    event.preventDefault();
    event.currentTarget.focus();
    event.currentTarget.setPointerCapture(event.pointerId);
    sidebarOverlayResizeDragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startWidth: sidebarPanelRef.current?.getBoundingClientRect().width || sidebarWidth,
    };
  }, [sidebarWidth]);

  const handleSidebarOverlayResizePointerMove = useCallback((
    event: PointerEvent<HTMLButtonElement>,
  ) => {
    const dragState = sidebarOverlayResizeDragRef.current;
    if (!dragState || dragState.pointerId !== event.pointerId) return;

    event.preventDefault();
    updateSidebarOverlayWidth(dragState.startWidth + event.clientX - dragState.startX);
  }, [updateSidebarOverlayWidth]);

  const handleSidebarOverlayResizePointerEnd = useCallback((
    event: PointerEvent<HTMLButtonElement>,
  ) => {
    const dragState = sidebarOverlayResizeDragRef.current;
    if (!dragState || dragState.pointerId !== event.pointerId) return;

    sidebarOverlayResizeDragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }, []);

  const handleSidebarOverlayResizeKeyDown = useCallback((
    event: KeyboardEvent<HTMLButtonElement>,
  ) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      updateSidebarOverlayWidth(sidebarWidth - WORKBENCH_PANEL_WIDTH_KEYBOARD_STEP);
      return;
    }

    if (event.key === 'ArrowRight') {
      event.preventDefault();
      updateSidebarOverlayWidth(sidebarWidth + WORKBENCH_PANEL_WIDTH_KEYBOARD_STEP);
      return;
    }

    if (event.key === 'Home') {
      event.preventDefault();
      updateSidebarOverlayWidth(MIN_SIDEBAR_WIDTH);
      return;
    }

    if (event.key === 'End') {
      event.preventDefault();
      updateSidebarOverlayWidth(getSidebarOverlayWidthLimit());
    }
  }, [getSidebarOverlayWidthLimit, sidebarWidth, updateSidebarOverlayWidth]);

  const commitPanelWidths = useCallback((
    panel: WorkbenchResizablePanel,
    panelWidth: number,
    otherPanelWidth?: number,
  ) => {
    persistPanelWidth(panel, panelWidth);
    if (otherPanelWidth !== undefined) persistPanelWidth(panel === 'sidebar' ? 'context' : 'sidebar', otherPanelWidth);
    if (panel === 'sidebar') {
      setSidebarWidth(panelWidth);
      if (otherPanelWidth !== undefined) setContextWidth(otherPanelWidth);
      return;
    }

    setContextWidth(panelWidth);
    if (otherPanelWidth !== undefined) setSidebarWidth(otherPanelWidth);
  }, [persistPanelWidth]);

  const restoreMainStageWithPanelWidth = useCallback((
    panel: WorkbenchResizablePanel,
    requestedPanelWidth: number,
  ) => {
    if (panel === 'sidebar') {
      setMainStageSnapOwner(null);
      updateSidebarOverlayWidth(requestedPanelWidth);
      return;
    }

    const gridWidth = renderedGridWidth
      || workbenchGridRef.current?.getBoundingClientRect().width
      || 0;
    const activeHandleCount = Number(isContextOpen);
    const panelBudget = Math.max(
      0,
      gridWidth - WORKBENCH_MAIN_MIN_WIDTH - (activeHandleCount * WORKBENCH_RESIZE_HANDLE_WIDTH),
    );
    const panelMinWidth = MIN_CONTEXT_WIDTH;
    const nextPanelWidth = clampPanelWidth(
      requestedPanelWidth,
      panelMinWidth,
      panelBudget,
    );

    setMainStageSnapOwner(null);
    commitPanelWidths(panel, nextPanelWidth);
  }, [
    commitPanelWidths,
    isContextOpen,
    renderedGridWidth,
    updateSidebarOverlayWidth,
  ]);

  const reconcileSnappedPanelWidthsForOpenState = useCallback((
    _nextSidebarOpen: boolean,
    nextContextOpen: boolean,
  ) => {
    if (mainStageSnapOwner !== 'context' || !nextContextOpen) return;

    const gridWidth = renderedGridWidth
      || workbenchGridRef.current?.getBoundingClientRect().width
      || 0;
    if (gridWidth <= 0) return;

    setContextWidth(Math.max(
      MIN_CONTEXT_WIDTH,
      gridWidth - WORKBENCH_RESIZE_HANDLE_WIDTH,
    ));
  }, [mainStageSnapOwner, renderedGridWidth]);

  const reconcileVisiblePanelWidthsForOpenState = useCallback((
    _nextSidebarOpen: boolean,
    nextContextOpen: boolean,
  ) => {
    const gridWidth = renderedGridWidth
      || workbenchGridRef.current?.getBoundingClientRect().width
      || 0;
    if (gridWidth <= 0) return;

    const handleWidth = Number(nextContextOpen) * WORKBENCH_RESIZE_HANDLE_WIDTH;
    const panelBudget = Math.max(
      0,
      gridWidth - WORKBENCH_MAIN_MIN_WIDTH - handleWidth,
    );

    if (nextContextOpen) {
      setContextWidth(clampPanelWidth(
        contextWidth,
        MIN_CONTEXT_WIDTH,
        panelBudget,
      ));
    }
  }, [contextWidth, renderedGridWidth]);

  const handlePanelResizePointerDown = useCallback((
    panel: WorkbenchResizablePanel,
    event: PointerEvent<HTMLButtonElement>,
  ) => {
    event.preventDefault();
    event.currentTarget.focus();
    event.currentTarget.setPointerCapture(event.pointerId);
    const startSidebarWidth = sidebarPanelRef.current?.getBoundingClientRect().width || sidebarWidth;
    const startContextWidth = contextPanelRef.current?.getBoundingClientRect().width || contextWidth;
    const startWidth = panel === 'sidebar' ? startSidebarWidth : startContextWidth;
    const startOtherWidth = panel === 'sidebar'
      ? (isContextOpen ? startContextWidth : 0)
      : 0;
    const gridWidth = renderedGridWidth
      || workbenchGridRef.current?.getBoundingClientRect().width
      || 0;
    const activeHandleCount = Number(isContextOpen);
    const startMainStageWidth = Math.max(
      0,
      gridWidth
        - (isContextOpen ? startContextWidth : 0)
        - (activeHandleCount * WORKBENCH_RESIZE_HANDLE_WIDTH),
    );
    const otherPanelMinimumWidth = panel === 'sidebar'
      ? (isContextOpen ? MIN_CONTEXT_WIDTH : 0)
      : 0;
    panelResizeDragRef.current = {
      panel,
      pointerId: event.pointerId,
      startX: event.clientX,
      startWidth,
      startOtherWidth,
      startMainStageWidth,
      startMainStageSnapOwner: isMainStageSnapped ? mainStageSnapOwner : null,
      visiblePanelWidthLimit: getPanelWidthLimit(panel, true, otherPanelMinimumWidth),
      snappedPanelWidthLimit: getPanelWidthLimit(panel, false, otherPanelMinimumWidth),
    };
  }, [
    contextWidth,
    getPanelWidthLimit,
    isContextOpen,
    isMainStageSnapped,
    mainStageSnapOwner,
    renderedGridWidth,
    sidebarWidth,
  ]);

  const handlePanelResizePointerMove = useCallback((event: PointerEvent<HTMLButtonElement>) => {
    const dragState = panelResizeDragRef.current;
    if (!dragState || dragState.pointerId !== event.pointerId) return;

    event.preventDefault();
    const deltaX = event.clientX - dragState.startX;
    const requestedWidth = dragState.panel === 'sidebar'
      ? dragState.startWidth + deltaX
      : dragState.startWidth - deltaX;
    const panelMinWidth = dragState.panel === 'sidebar' ? MIN_SIDEBAR_WIDTH : MIN_CONTEXT_WIDTH;
    const isOtherPanelOpen = dragState.panel === 'sidebar' && isContextOpen;
    const otherPanelMinWidth = dragState.panel === 'sidebar' ? MIN_CONTEXT_WIDTH : MIN_SIDEBAR_WIDTH;

    // Visible main: hold it at 420px through the dead-zone, then jump the grid track to 0px.
    if (dragState.startMainStageSnapOwner === null) {
      const rawMainStageWidth = dragState.snappedPanelWidthLimit - requestedWidth;
      const shouldSnapMainStage = dragState.panel === 'sidebar'
        ? rawMainStageWidth <= WORKBENCH_MAIN_SNAP_THRESHOLD
        : rawMainStageWidth < WORKBENCH_MAIN_SNAP_THRESHOLD;
      if (shouldSnapMainStage) {
        const nextPanelWidth = clampPanelWidth(
          requestedWidth,
          panelMinWidth,
          dragState.snappedPanelWidthLimit,
        );
        setMainStageSnapOwner(dragState.panel);
        commitPanelWidths(
          dragState.panel,
          isOtherPanelOpen ? nextPanelWidth : dragState.snappedPanelWidthLimit,
          isOtherPanelOpen
            ? Math.max(
              otherPanelMinWidth,
              dragState.snappedPanelWidthLimit + otherPanelMinWidth - nextPanelWidth,
            )
            : undefined,
        );
        return;
      }

      const growthIntent = Math.max(0, requestedWidth - dragState.startWidth);
      const mainStageReductionCapacity = Math.max(
        0,
        dragState.startMainStageWidth - WORKBENCH_MAIN_MIN_WIDTH,
      );
      const mainStageReduction = Math.min(growthIntent, mainStageReductionCapacity);
      const otherPanelReductionCapacity = isOtherPanelOpen
        ? Math.max(0, dragState.startOtherWidth - otherPanelMinWidth)
        : 0;
      const otherPanelReduction = Math.min(
        Math.max(0, growthIntent - mainStageReduction),
        otherPanelReductionCapacity,
      );
      const appliedGrowth = mainStageReduction + otherPanelReduction;

      setMainStageSnapOwner(null);
      commitPanelWidths(
        dragState.panel,
        growthIntent > 0
          ? Math.min(dragState.visiblePanelWidthLimit, dragState.startWidth + appliedGrowth)
          : clampPanelWidth(requestedWidth, panelMinWidth, dragState.visiblePanelWidthLimit),
        isOtherPanelOpen
          ? Math.max(otherPanelMinWidth, dragState.startOtherWidth - otherPanelReduction)
          : undefined,
      );
      return;
    }

    // Snapped main: the far sibling's remaining capacity shortens the reverse hysteresis.
    const shrinkIntent = dragState.startWidth - requestedWidth;
    const otherPanelExtraWidth = isOtherPanelOpen
      ? Math.max(0, dragState.startOtherWidth - otherPanelMinWidth)
      : 0;
    const snapReleaseIntent = Math.max(
      0,
      WORKBENCH_MAIN_SNAP_THRESHOLD - otherPanelExtraWidth,
    );
    const shouldRestoreMainStage = dragState.panel === 'sidebar'
      ? shrinkIntent > snapReleaseIntent
      : shrinkIntent >= snapReleaseIntent;
    if (shouldRestoreMainStage) {
      const snappedPanelBudget = dragState.snappedPanelWidthLimit
        + (isOtherPanelOpen ? otherPanelMinWidth : 0);
      const targetMainStageWidth = Math.min(
        Math.max(WORKBENCH_MAIN_MIN_WIDTH, shrinkIntent),
        snappedPanelBudget - panelMinWidth - (isOtherPanelOpen ? otherPanelMinWidth : 0),
      );
      const preferredOtherPanelWidth = isOtherPanelOpen
        ? (shrinkIntent < WORKBENCH_MAIN_MIN_WIDTH
          ? Math.max(
            otherPanelMinWidth,
            dragState.startOtherWidth + shrinkIntent - WORKBENCH_MAIN_MIN_WIDTH,
          )
          : dragState.startOtherWidth)
        : 0;
      const nextPanelWidth = clampPanelWidth(
        snappedPanelBudget - targetMainStageWidth - preferredOtherPanelWidth,
        panelMinWidth,
        snappedPanelBudget
          - targetMainStageWidth
          - (isOtherPanelOpen ? otherPanelMinWidth : 0),
      );
      const nextOtherPanelWidth = snappedPanelBudget
        - targetMainStageWidth
        - nextPanelWidth;

      setMainStageSnapOwner(null);
      commitPanelWidths(
        dragState.panel,
        nextPanelWidth,
        isOtherPanelOpen ? nextOtherPanelWidth : undefined,
      );
      return;
    }

    if (shrinkIntent < 0 && isOtherPanelOpen) {
      const transferredWidth = Math.min(
        -shrinkIntent,
        Math.max(0, dragState.startOtherWidth - otherPanelMinWidth),
      );
      if (transferredWidth <= 0) return;

      setMainStageSnapOwner(dragState.panel);
      commitPanelWidths(
        dragState.panel,
        dragState.startWidth + transferredWidth,
        dragState.startOtherWidth - transferredWidth,
      );
      return;
    }

    setMainStageSnapOwner(dragState.startMainStageSnapOwner);
    commitPanelWidths(
      dragState.panel,
      dragState.startWidth,
      isOtherPanelOpen ? dragState.startOtherWidth : undefined,
    );
  }, [commitPanelWidths, isContextOpen]);

  const handlePanelResizePointerEnd = useCallback((event: PointerEvent<HTMLButtonElement>) => {
    const dragState = panelResizeDragRef.current;
    if (!dragState || dragState.pointerId !== event.pointerId) return;

    panelResizeDragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }, []);

  const handlePanelResizeKeyDown = useCallback((
    panel: WorkbenchResizablePanel,
    event: KeyboardEvent<HTMLButtonElement>,
  ) => {
    const currentWidth = panel === 'sidebar' ? sidebarWidth : contextWidth;
    const direction = panel === 'sidebar' ? 1 : -1;
    const isOtherPanelOpen = panel === 'sidebar' && isContextOpen;
    const otherPanelWidth = panel === 'sidebar' ? contextWidth : sidebarWidth;
    const otherPanelMinWidth = panel === 'sidebar' ? MIN_CONTEXT_WIDTH : MIN_SIDEBAR_WIDTH;
    const reservedOtherPanelWidth = isOtherPanelOpen ? otherPanelMinWidth : 0;
    const visiblePanelWidthLimit = getPanelWidthLimit(panel, true, reservedOtherPanelWidth);
    const snappedPanelWidthLimit = getPanelWidthLimit(panel, false, reservedOtherPanelWidth);

    const snapMainStageToPanel = () => {
      setMainStageSnapOwner(panel);
      commitPanelWidths(
        panel,
        snappedPanelWidthLimit,
        isOtherPanelOpen ? otherPanelMinWidth : undefined,
      );
    };

    const resizeWithArrow = (nextWidth: number) => {
      const isGrowing = nextWidth > currentWidth;
      if (mainStageSnapOwner !== null) {
        if (!isGrowing) {
          restoreMainStageWithPanelWidth(panel, visiblePanelWidthLimit);
          return;
        }

        const transferredWidth = isOtherPanelOpen
          ? Math.min(
            nextWidth - currentWidth,
            Math.max(0, otherPanelWidth - otherPanelMinWidth),
          )
          : 0;
        if (transferredWidth > 0) {
          setMainStageSnapOwner(panel);
          commitPanelWidths(
            panel,
            currentWidth + transferredWidth,
            otherPanelWidth - transferredWidth,
          );
        }
        return;
      }

      if (isGrowing) {
        const gridWidth = renderedGridWidth
          || workbenchGridRef.current?.getBoundingClientRect().width
          || 0;
        const activeHandleCount = Number(isContextOpen);
        const currentMainStageWidth = Math.max(
          0,
          gridWidth
            - (isContextOpen ? contextWidth : 0)
            - (activeHandleCount * WORKBENCH_RESIZE_HANDLE_WIDTH),
        );
        const mainStageReductionCapacity = Math.max(
          0,
          currentMainStageWidth - WORKBENCH_MAIN_MIN_WIDTH,
        );
        const otherPanelReductionCapacity = isOtherPanelOpen
          ? Math.max(0, otherPanelWidth - otherPanelMinWidth)
          : 0;
        const availableGrowth = mainStageReductionCapacity + otherPanelReductionCapacity;

        if (availableGrowth <= 0.5) {
          snapMainStageToPanel();
          return;
        }

        const appliedGrowth = Math.min(nextWidth - currentWidth, availableGrowth);
        const mainStageReduction = Math.min(appliedGrowth, mainStageReductionCapacity);
        const otherPanelReduction = Math.min(
          appliedGrowth - mainStageReduction,
          otherPanelReductionCapacity,
        );
        commitPanelWidths(
          panel,
          currentWidth + mainStageReduction + otherPanelReduction,
          isOtherPanelOpen ? otherPanelWidth - otherPanelReduction : undefined,
        );
        return;
      }

      setPanelWidth(panel, nextWidth, true);
    };

    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      resizeWithArrow(currentWidth - (WORKBENCH_PANEL_WIDTH_KEYBOARD_STEP * direction));
      return;
    }

    if (event.key === 'ArrowRight') {
      event.preventDefault();
      resizeWithArrow(currentWidth + (WORKBENCH_PANEL_WIDTH_KEYBOARD_STEP * direction));
      return;
    }

    if (event.key === 'Home') {
      event.preventDefault();
      restoreMainStageWithPanelWidth(
        panel,
        panel === 'sidebar' ? MIN_SIDEBAR_WIDTH : MIN_CONTEXT_WIDTH,
      );
      return;
    }

    if (event.key === 'End') {
      event.preventDefault();
      snapMainStageToPanel();
    }
  }, [
    commitPanelWidths,
    contextWidth,
    getPanelWidthLimit,
    isContextOpen,
    mainStageSnapOwner,
    renderedGridWidth,
    restoreMainStageWithPanelWidth,
    setPanelWidth,
    sidebarWidth,
  ]);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') {
      const leftOpen = disclosurePersistenceEnabled && (readWorkbenchDisclosurePreference(WORKBENCH_DISCLOSURE_KEYS.leftSidebar) ?? false);
      setIsSidebarOpen(leftOpen);
      setIsSidebarManuallyOpened(leftOpen);
      setIsContextOpen(disclosurePersistenceEnabled
        ? readWorkbenchDisclosurePreference(WORKBENCH_DISCLOSURE_KEYS.rightSidebar) ?? true
        : true);
      setIsCompactLayout(false);
      setIsLayoutReady(true);
      return;
    }

    const mediaQuery = window.matchMedia(COMPACT_WORKBENCH_MEDIA_QUERY);
    const syncLayoutMode = (nextIsCompactLayout: boolean) => {
      setIsCompactLayout(nextIsCompactLayout);
      setIsLayoutReady(true);

      if (previousIsCompactLayoutRef.current !== nextIsCompactLayout) {
        const activeElement = document.activeElement;
        setIsSidebarManuallyOpened(false);
        previousSidebarOpenRef.current = false;
        previousContextOpenRef.current = false;
        if (nextIsCompactLayout) {
          const shouldRestoreSidebarFocus = activeElement instanceof HTMLElement
            && (
              sidebarPanelRef.current?.contains(activeElement)
              || activeElement === sidebarResizeHandleRef.current
            );
          const shouldRestoreContextFocus = activeElement instanceof HTMLElement
            && (
              contextPanelRef.current?.contains(activeElement)
              || activeElement === contextResizeHandleRef.current
            );

          const leftOpen = disclosurePersistenceEnabled && (readWorkbenchDisclosurePreference(WORKBENCH_DISCLOSURE_KEYS.mobileLeftSidebar) ?? false);
          setIsSidebarOpen(leftOpen);
          setIsSidebarManuallyOpened(leftOpen);
          setIsContextOpen(!leftOpen && disclosurePersistenceEnabled && (readWorkbenchDisclosurePreference(WORKBENCH_DISCLOSURE_KEYS.mobileRightSidebar) ?? false));
          if (shouldRestoreSidebarFocus) {
            requestAnimationFrame(() => sidebarTriggerRef.current?.focus());
          } else if (shouldRestoreContextFocus) {
            requestAnimationFrame(() => contextTriggerRef.current?.focus());
          }
        } else {
          const gridWidth = workbenchGridRef.current?.getBoundingClientRect().width || 0;
          const snapOwner = mainStageSnapOwnerRef.current === 'context' ? 'context' : null;
          if (mainStageSnapOwnerRef.current === 'sidebar') setMainStageSnapOwner(null);
          if (gridWidth > 0) {
            const panelBudget = Math.max(
              0,
              gridWidth - WORKBENCH_RESIZE_HANDLE_WIDTH
                - (snapOwner === null ? WORKBENCH_MAIN_MIN_WIDTH : 0),
            );
            if (snapOwner === 'context') {
              setContextWidth(Math.max(MIN_CONTEXT_WIDTH, panelBudget));
            } else {
              setContextWidth(clampPanelWidth(
                contextWidthRef.current,
                MIN_CONTEXT_WIDTH,
                panelBudget,
              ));
            }
            setRenderedGridWidth(Math.round(gridWidth));
          }
          const leftOpen = disclosurePersistenceEnabled && (readWorkbenchDisclosurePreference(WORKBENCH_DISCLOSURE_KEYS.leftSidebar) ?? false);
          setIsSidebarOpen(leftOpen);
          setIsSidebarManuallyOpened(leftOpen);
          setIsContextOpen(disclosurePersistenceEnabled
            ? readWorkbenchDisclosurePreference(WORKBENCH_DISCLOSURE_KEYS.rightSidebar) ?? true
            : true);
          const shouldMoveFocusBeforeMainStageSnap = snapOwner !== null
            && activeElement instanceof HTMLElement
            && mainStageRef.current?.contains(activeElement);
          if (shouldMoveFocusBeforeMainStageSnap) {
            contextTriggerRef.current?.focus();
          } else if (activeElement === sidebarCloseRef.current) {
            requestAnimationFrame(() => sidebarTriggerRef.current?.focus());
          } else if (activeElement === contextCloseRef.current) {
            requestAnimationFrame(() => contextTriggerRef.current?.focus());
          }
        }
        previousIsCompactLayoutRef.current = nextIsCompactLayout;
      }
    };
    const handleMediaChange = () => {
      const scale = Number(getComputedStyle(document.documentElement).getPropertyValue('--ui-scale')) || 1;
      syncLayoutMode(mediaQuery.matches || window.innerWidth < COMPACT_WORKBENCH_WIDTH * scale);
    };
    handleMediaChange();
    mediaQuery.addEventListener('change', handleMediaChange);
    window.addEventListener('resize', handleMediaChange);
    window.addEventListener('pfm-ui-tokens-changed', handleMediaChange);

    return () => {
      mediaQuery.removeEventListener('change', handleMediaChange);
      window.removeEventListener('resize', handleMediaChange);
      window.removeEventListener('pfm-ui-tokens-changed', handleMediaChange);
    };
  }, [disclosurePersistenceEnabled]);

  useEffect(() => {
    if (!isCompactDrawerOpen || !isLayoutReady) return undefined;

    const headerBoundary = getGlobalHeaderBoundary();
    if (!headerBoundary) return undefined;

    const root = document.documentElement;
    const propertyName = '--pfm-drawer-viewport-top';
    const previousValue = root.style.getPropertyValue(propertyName);
    const previousPriority = root.style.getPropertyPriority(propertyName);
    let animationFrame: number | null = null;

    const syncDrawerBoundary = () => {
      const viewportTop = getDrawerViewportTop(headerBoundary);
      root.style.setProperty(propertyName, `${viewportTop}px`);
    };
    const scheduleDrawerBoundarySync = () => {
      if (animationFrame !== null) window.cancelAnimationFrame(animationFrame);
      animationFrame = window.requestAnimationFrame(() => {
        animationFrame = null;
        syncDrawerBoundary();
      });
    };

    syncDrawerBoundary();
    const resizeObserver = typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(scheduleDrawerBoundarySync);
    resizeObserver?.observe(headerBoundary);
    window.addEventListener('resize', scheduleDrawerBoundarySync);
    window.addEventListener('scroll', scheduleDrawerBoundarySync, { passive: true });
    window.visualViewport?.addEventListener('resize', scheduleDrawerBoundarySync);
    window.visualViewport?.addEventListener('scroll', scheduleDrawerBoundarySync);

    return () => {
      if (animationFrame !== null) window.cancelAnimationFrame(animationFrame);
      resizeObserver?.disconnect();
      window.removeEventListener('resize', scheduleDrawerBoundarySync);
      window.removeEventListener('scroll', scheduleDrawerBoundarySync);
      window.visualViewport?.removeEventListener('resize', scheduleDrawerBoundarySync);
      window.visualViewport?.removeEventListener('scroll', scheduleDrawerBoundarySync);
      if (previousValue) {
        root.style.setProperty(propertyName, previousValue, previousPriority);
      } else {
        root.style.removeProperty(propertyName);
      }
    };
  }, [isCompactDrawerOpen, isLayoutReady]);

  useEffect(() => {
    if (!isSidebarModal || !isLayoutReady) return undefined;

    let animationFrame: number | null = null;
    const scheduleAnchorSync = () => {
      if (animationFrame !== null) window.cancelAnimationFrame(animationFrame);
      animationFrame = window.requestAnimationFrame(() => {
        animationFrame = null;
        captureCompactSidebarToggleAnchor();
      });
    };

    captureCompactSidebarToggleAnchor();
    window.addEventListener('resize', scheduleAnchorSync);
    window.visualViewport?.addEventListener('resize', scheduleAnchorSync);

    return () => {
      if (animationFrame !== null) window.cancelAnimationFrame(animationFrame);
      window.removeEventListener('resize', scheduleAnchorSync);
      window.visualViewport?.removeEventListener('resize', scheduleAnchorSync);
    };
  }, [captureCompactSidebarToggleAnchor, isLayoutReady, isSidebarModal]);

  useEffect(() => {
    const appHeader = getGlobalHeaderBoundary();
    const drawerBackgroundElements = [appHeader]
      .filter((element): element is HTMLElement => !!element);
    const mainStage = mainStageRef.current;
    const inactiveDrawerPanels = [
      isSidebarOpen ? contextPanelRef.current : null,
      isContextOpen ? sidebarPanelRef.current : null,
    ].filter((element): element is HTMLElement => !!element);
    drawerBackgroundElements.forEach(element => {
      element.toggleAttribute('inert', isCompactDrawerOpen);
      if (isCompactDrawerOpen) {
        element.setAttribute('aria-hidden', 'true');
        element.setAttribute('data-pfm-drawer-inert', 'true');
      } else {
        element.removeAttribute('aria-hidden');
        element.removeAttribute('data-pfm-drawer-inert');
      }
    });
    const isMainStageInactive = isCompactDrawerOpen || isMainStageSnapped;
    mainStage?.toggleAttribute('inert', isMainStageInactive);
    if (isMainStageInactive) {
      mainStage?.setAttribute('aria-hidden', 'true');
      mainStage?.setAttribute('data-pfm-main-inert', 'true');
    } else {
      mainStage?.removeAttribute('aria-hidden');
      mainStage?.removeAttribute('data-pfm-main-inert');
    }
    inactiveDrawerPanels.forEach(element => {
      element.toggleAttribute('inert', isCompactDrawerOpen);
    });

    const root = document.documentElement;
    const previousRootOverflow = root.style.overflow;
    const previousRootOverscrollBehavior = root.style.overscrollBehavior;
    const previousBodyOverflow = document.body.style.overflow;
    const previousBodyOverscrollBehavior = document.body.style.overscrollBehavior;
    const previousBodyPaddingRight = document.body.style.paddingRight;
    if (isCompactDrawerOpen) {
      const scrollbarCompensation = Math.max(0, window.innerWidth - root.clientWidth);
      const computedBodyPaddingRight = Number.parseFloat(window.getComputedStyle(document.body).paddingRight) || 0;
      root.style.overflow = 'hidden';
      root.style.overscrollBehavior = 'none';
      document.body.style.overflow = 'hidden';
      document.body.style.overscrollBehavior = 'none';
      if (scrollbarCompensation > 0) {
        document.body.style.paddingRight = `${computedBodyPaddingRight + scrollbarCompensation}px`;
      }
    }

    return () => {
      drawerBackgroundElements.forEach(element => {
        element.removeAttribute('inert');
        element.removeAttribute('aria-hidden');
        element.removeAttribute('data-pfm-drawer-inert');
      });
      mainStage?.removeAttribute('inert');
      mainStage?.removeAttribute('aria-hidden');
      mainStage?.removeAttribute('data-pfm-main-inert');
      inactiveDrawerPanels.forEach(element => element.removeAttribute('inert'));
      root.style.overflow = previousRootOverflow;
      root.style.overscrollBehavior = previousRootOverscrollBehavior;
      document.body.style.overflow = previousBodyOverflow;
      document.body.style.overscrollBehavior = previousBodyOverscrollBehavior;
      document.body.style.paddingRight = previousBodyPaddingRight;
    };
  }, [isCompactDrawerOpen, isContextOpen, isMainStageSnapped, isSidebarOpen]);

  const focusActiveWorkbenchTab = useCallback(() => {
    const activeTab = mainStageRef.current?.querySelector<HTMLElement>(
      '[role="tab"][data-state="active"]',
    );
    (activeTab ?? mainStageRef.current)?.focus();
  }, []);

  useEffect(() => {
    const grid = workbenchGridRef.current;
    if (!grid || !isLayoutReady || isCompactLayout) return undefined;

    const reconcilePanelWidths = () => {
      const gridWidth = grid.getBoundingClientRect().width;
      if (gridWidth <= 0) return;
      const roundedGridWidth = Math.round(gridWidth);
      setRenderedGridWidth(current => current === roundedGridWidth ? current : roundedGridWidth);

      const sidebarWidthLimit = Math.max(
        MIN_SIDEBAR_WIDTH,
        Math.min(MAX_SIDEBAR_WIDTH, gridWidth - 44),
      );
      if (sidebarWidth > sidebarWidthLimit) setSidebarWidth(sidebarWidthLimit);

      const snapOwnerIsOpen = mainStageSnapOwner === 'context' && isContextOpen;
      if (mainStageSnapOwner !== null && !snapOwnerIsOpen) {
        setMainStageSnapOwner(null);
        return;
      }

      const handleWidth = Number(isContextOpen) * WORKBENCH_RESIZE_HANDLE_WIDTH;
      const panelBudget = Math.max(
        0,
        gridWidth - (mainStageSnapOwner === null ? WORKBENCH_MAIN_MIN_WIDTH : 0) - handleWidth,
      );

      if (mainStageSnapOwner === 'context') {
        const nextContextWidth = Math.max(MIN_CONTEXT_WIDTH, panelBudget);
        if (nextContextWidth !== contextWidth) setContextWidth(nextContextWidth);
        return;
      }

      if (isContextOpen) {
        const nextContextWidth = clampPanelWidth(
          useDefaultContextRatioRef.current && !panelResizeDragRef.current
            ? (gridWidth - WORKBENCH_RESIZE_HANDLE_WIDTH) / 4
            : contextWidthRef.current,
          MIN_CONTEXT_WIDTH,
          panelBudget,
        );
        if (nextContextWidth !== contextWidth) setContextWidth(nextContextWidth);
      }
    };

    reconcilePanelWidths();

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', reconcilePanelWidths);
      return () => window.removeEventListener('resize', reconcilePanelWidths);
    }

    const observer = new ResizeObserver(reconcilePanelWidths);
    observer.observe(grid);
    return () => observer.disconnect();
  }, [
    contextWidth,
    isCompactLayout,
    isContextOpen,
    isLayoutReady,
    mainStageSnapOwner,
    sidebarWidth,
  ]);

  useEffect(() => {
    if (!isCompactLayout || !isLayoutReady) return;

    let focusTimer: number | null = null;
    if (isSidebarModal && !previousSidebarOpenRef.current) {
      focusTimer = window.setTimeout(() => {
        if (sidebarPanelRef.current?.dataset.open === 'true') sidebarCloseRef.current?.focus();
      }, 220);
    } else if (!isSidebarModal && previousSidebarOpenRef.current) {
      if (focusWorkspaceAfterSidebarSelectionRef.current) {
        focusWorkspaceAfterSidebarSelectionRef.current = false;
        focusActiveWorkbenchTab();
      } else {
        sidebarTriggerRef.current?.focus();
      }
    }
    previousSidebarOpenRef.current = isSidebarModal;

    return () => {
      if (focusTimer !== null) window.clearTimeout(focusTimer);
    };
  }, [focusActiveWorkbenchTab, isCompactLayout, isLayoutReady, isSidebarModal]);

  useEffect(() => {
    if (previousSidebarSelectionSignalRef.current === sidebarSelectionSignal) return;
    previousSidebarSelectionSignalRef.current = sidebarSelectionSignal;
    if (!isLayoutReady || !isSidebarOpen) return;
    if (!isCompactLayout && isSidebarManuallyOpened) return;

    focusWorkspaceAfterSidebarSelectionRef.current = isSidebarModal;
    if (!isSidebarModal && sidebarPanelRef.current?.contains(document.activeElement)) {
      focusActiveWorkbenchTab();
    }
    setIsSidebarOpen(false);
  }, [
    focusActiveWorkbenchTab,
    isCompactLayout,
    isLayoutReady,
    isSidebarManuallyOpened,
    isSidebarModal,
    isSidebarOpen,
    sidebarSelectionSignal,
  ]);

  useEffect(() => {
    if (!isCompactLayout || !isLayoutReady) return;

    let focusTimer: number | null = null;
    if (isContextOpen && !previousContextOpenRef.current) {
      focusTimer = window.setTimeout(() => {
        if (contextPanelRef.current?.dataset.open === 'true') contextCloseRef.current?.focus();
      }, 220);
    } else if (!isContextOpen && previousContextOpenRef.current) {
      if (contextPanelEnabled) contextTriggerRef.current?.focus();
      else focusActiveWorkbenchTab();
    }
    previousContextOpenRef.current = isContextOpen;

    return () => {
      if (focusTimer !== null) window.clearTimeout(focusTimer);
    };
  }, [contextPanelEnabled, focusActiveWorkbenchTab, isCompactLayout, isContextOpen, isLayoutReady]);

  const toggleSidebar = useCallback(() => {
    persistPanelOpen('sidebar', !isSidebarOpen);
    if (isSidebarOpen) {
      setIsSidebarOpen(false);
      setIsSidebarManuallyOpened(false);
      return;
    }

    if (isCompactLayout) {
      setIsContextOpen(false);
      persistPanelOpen('context', false);
      captureCompactSidebarToggleAnchor();
    }
    setIsSidebarManuallyOpened(true);
    setIsSidebarOpen(true);
  }, [
    captureCompactSidebarToggleAnchor,
    isCompactLayout,
    isSidebarOpen,
    persistPanelOpen,
  ]);

  // Hover capability is independent of the compact drawer's viewport breakpoint.
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mediaQuery = window.matchMedia(WORKSPACE_HOVER_MEDIA_QUERY);
    const syncHoverCapability = () => setSupportsWorkspaceHover(mediaQuery.matches);
    syncHoverCapability();
    mediaQuery.addEventListener('change', syncHoverCapability);
    return () => mediaQuery.removeEventListener('change', syncHoverCapability);
  }, []);

  const handleEdgeRevealPointerEnter = useCallback((event: PointerEvent<HTMLDivElement>) => {
    if (
      !sidebarEdgeRevealEnabled
      || !supportsWorkspaceHover
      || event.pointerType !== 'mouse'
      || event.buttons !== 0
      || isCompactDrawerOpen
      || isMainStageSnapped
      || isSidebarOpen
    ) return;

    setIsSidebarManuallyOpened(false);
    setIsSidebarOpen(true);
  }, [isCompactDrawerOpen, isMainStageSnapped, isSidebarOpen, sidebarEdgeRevealEnabled, supportsWorkspaceHover]);

  useEffect(() => {
    if (
      (sidebarEdgeRevealEnabled && supportsWorkspaceHover)
      || !isSidebarOpen
      || isSidebarManuallyOpened
    ) return;

    if (sidebarPanelRef.current?.contains(document.activeElement)) {
      sidebarTriggerRef.current?.focus();
    }
    setIsSidebarOpen(false);
  }, [isSidebarManuallyOpened, isSidebarOpen, sidebarEdgeRevealEnabled, supportsWorkspaceHover]);

  const handleMainStagePointerEnter = useCallback((event: PointerEvent<HTMLElement>) => {
    if (
      event.pointerType !== 'mouse'
      || !isSidebarOpen
      || isSidebarManuallyOpened
    ) return;

    if (sidebarPanelRef.current?.contains(document.activeElement)) {
      sidebarTriggerRef.current?.focus();
    }
    setIsSidebarOpen(false);
  }, [isSidebarManuallyOpened, isSidebarOpen]);

  const toggleContextPanel = useCallback(() => {
    const nextContextOpen = !isContextOpen;
    if (isCompactLayout) {
      setIsSidebarOpen(false);
      setIsSidebarManuallyOpened(false);
      persistPanelOpen('sidebar', false);
    } else if (isContextOpen && mainStageSnapOwner === 'context') {
      setMainStageSnapOwner(null);
      reconcileVisiblePanelWidthsForOpenState(false, nextContextOpen);
    } else if (mainStageSnapOwner !== null) {
      reconcileSnappedPanelWidthsForOpenState(false, nextContextOpen);
    } else {
      reconcileVisiblePanelWidthsForOpenState(false, nextContextOpen);
    }
    setIsContextOpen(nextContextOpen);
    persistPanelOpen('context', nextContextOpen);
  }, [
    persistPanelOpen,
    isCompactLayout,
    isContextOpen,
    mainStageSnapOwner,
    reconcileSnappedPanelWidthsForOpenState,
    reconcileVisiblePanelWidthsForOpenState,
  ]);

  const toggleWorkbenchFullscreen = useCallback(async () => {
    const grid = workbenchGridRef.current;
    if (!grid) return;

    if (document.fullscreenElement === grid) {
      await document.exitFullscreen();
      return;
    }

    if (document.fullscreenElement) await document.exitFullscreen();

    beforeFullscreenRef.current = { sidebar: isSidebarOpen, manual: isSidebarManuallyOpened, context: isContextOpen };
    setIsSidebarOpen(false);
    setIsSidebarManuallyOpened(false);
    setIsContextOpen(true);
    if (!isCompactLayout) reconcileVisiblePanelWidthsForOpenState(false, true);
    try {
      await grid.requestFullscreen();
    } catch (error) {
      const previous = beforeFullscreenRef.current;
      beforeFullscreenRef.current = null;
      if (previous) {
        setIsSidebarOpen(previous.sidebar);
        setIsSidebarManuallyOpened(previous.manual);
        setIsContextOpen(previous.context);
      }
      throw error;
    }
  }, [isCompactLayout, isContextOpen, isSidebarManuallyOpened, isSidebarOpen, reconcileVisiblePanelWidthsForOpenState]);

  const closeCompactDrawers = useCallback(() => {
    persistPanelOpen('sidebar', false);
    persistPanelOpen('context', false);
    setIsSidebarOpen(false);
    setIsSidebarManuallyOpened(false);
    setIsContextOpen(false);
  }, [persistPanelOpen]);

  const closeManuallyOpenedSidebar = useCallback(() => {
    persistPanelOpen('sidebar', false);
    setIsSidebarOpen(false);
    setIsSidebarManuallyOpened(false);
    requestAnimationFrame(() => sidebarTriggerRef.current?.focus());
  }, [persistPanelOpen]);

  const handleCompactPanelKeyDown = useCallback((
    panel: 'sidebar' | 'context',
    event: KeyboardEvent<HTMLElement>,
  ) => {
    const panelElement = panel === 'sidebar' ? sidebarPanelRef.current : contextPanelRef.current;
    if (!panelElement?.contains(document.activeElement)) return;

    if (event.key === 'Escape' && !event.defaultPrevented) {
      persistPanelOpen(panel, false);
      event.preventDefault();
      if (panel === 'sidebar') {
        setIsSidebarOpen(false);
        setIsSidebarManuallyOpened(false);
        if (!isSidebarModal) sidebarTriggerRef.current?.focus();
      } else if (isCompactLayout) {
        setIsContextOpen(false);
      }
      return;
    }

    if (!isCompactLayout || (panel === 'sidebar' && !isSidebarModal)) return;

    if (event.key !== 'Tab') return;

    const focusableElements = getFocusableElements(panelElement);
    if (focusableElements.length === 0) {
      event.preventDefault();
      panelElement.focus();
      return;
    }

    const firstElement = focusableElements[0];
    const lastElement = focusableElements[focusableElements.length - 1];
    if (event.shiftKey && document.activeElement === firstElement) {
      event.preventDefault();
      lastElement.focus();
    } else if (!event.shiftKey && document.activeElement === lastElement) {
      event.preventDefault();
      firstElement.focus();
    }
  }, [isCompactLayout, isSidebarModal, persistPanelOpen]);

  const workbenchVariables = useMemo(() => ({
    '--workbench-grid-columns': gridTemplateColumns,
    '--pfm-workspace-overlay-width': `${sidebarWidth}px`,
    '--pfm-context-preferred-width': `${contextWidth}px`,
  }), [contextWidth, gridTemplateColumns, sidebarWidth]);

  useApplyCssVariables(workbenchSectionRef, workbenchVariables);

  const compactSidebarToggleStyle = useMemo<CSSProperties | undefined>(() => {
    if (!isSidebarModal || !compactSidebarToggleAnchor) return undefined;
    return {
      position: 'absolute',
      insetInlineStart: compactSidebarToggleAnchor.insetInlineStart,
      insetBlockStart: compactSidebarToggleAnchor.insetBlockStart,
    };
  }, [compactSidebarToggleAnchor, isSidebarModal]);

  return (
    <section
      ref={workbenchSectionRef}
      className={styles.workbenchSection}
      data-pfm-workbench="true"
      data-layout-ready={isLayoutReady ? 'true' : 'false'}
      data-compact={isCompactLayout ? 'true' : 'false'}
    >
      {isCompactDrawerOpen && isLayoutReady && typeof document !== 'undefined'
        ? createPortal(
          <div
            aria-hidden="true"
            className={styles.drawerBackdrop}
            data-pfm-drawer-backdrop="true"
            onPointerDown={closeCompactDrawers}
          />,
          document.body,
        )
        : null}
      <div className={styles.workbenchFrame}>
        <div className={styles.workbenchShell}>
          <div
            ref={workbenchGridRef}
            className={styles.workbenchGrid}
            data-pfm-workbench-grid="true"
            data-fullscreen={isWorkbenchFullscreen ? 'true' : 'false'}
            data-drawer-open={isCompactDrawerOpen ? 'true' : 'false'}
            data-main-stage-snapped={isMainStageSnapped ? 'true' : 'false'}
            data-sidebar-edge-open={isSidebarOpen && !isSidebarManuallyOpened ? 'true' : 'false'}
          >
            {sidebarEdgeRevealEnabled && (
              <div
                aria-hidden="true"
                className={styles.edgeRevealZone}
                data-pfm-workspace-edge="true"
                onPointerEnter={handleEdgeRevealPointerEnter}
              />
            )}
            {isLayoutReady
              && isSidebarOpen
              && !isCompactLayout && (
                <div
                  aria-hidden="true"
                  className={styles.workspaceBackdrop}
                  data-pfm-workspace-backdrop="true"
                  data-manually-opened={isSidebarManuallyOpened ? 'true' : 'false'}
                  onPointerDown={closeManuallyOpenedSidebar}
                />
              )}
            <aside
              id={sidebarPanelId}
              ref={sidebarPanelRef}
              className={cn(styles.sidePanel, styles.leftPanel)}
              data-open={isSidebarOpen ? 'true' : 'false'}
              data-hover-preview={supportsWorkspaceHover && !isSidebarManuallyOpened ? 'true' : 'false'}
              data-layout-ready={isLayoutReady ? 'true' : 'false'}
              role={isSidebarModal ? 'dialog' : undefined}
              aria-modal={isSidebarModal ? true : undefined}
              aria-label={t('simulation2.sidebar.workspace')}
              aria-hidden={!isSidebarOpen ? true : undefined}
              tabIndex={-1}
              onKeyDown={event => handleCompactPanelKeyDown('sidebar', event)}
              onTransitionEnd={event => {
                if (
                  event.target === event.currentTarget
                  && event.propertyName === 'transform'
                  && isSidebarModal
                ) sidebarCloseRef.current?.focus();
              }}
            >
              <Button
                ref={assignSidebarCloseRef}
                type="button"
                variant="ghost"
                size="icon"
                className={cn(styles.panelToggle, styles.workspaceToggle, styles.sidebarCloseToggle)}
                data-pfm-sidebar-toggle="drawer"
                style={compactSidebarToggleStyle}
                onClick={toggleSidebar}
                title={t('simulation2.layout.leftClose')}
                aria-label={t('simulation2.layout.leftClose')}
              >
                <MessagesSquare className={styles.workspaceToggleIcon} />
              </Button>
              <div className={styles.panelBody}>{sidebar}</div>
              {isSidebarOpen && !isCompactLayout && (
                <button
                  ref={sidebarResizeHandleRef}
                  type="button"
                  className={cn(styles.columnResizeHandle, styles.sidebarOverlayResizeHandle)}
                  title={t('simulation2.layout.leftResize')}
                  aria-label={t('simulation2.layout.leftResize')}
                  role="separator"
                  aria-orientation="vertical"
                  aria-valuemin={MIN_SIDEBAR_WIDTH}
                  aria-valuemax={Math.round(getSidebarOverlayWidthLimit())}
                  aria-valuenow={Math.round(sidebarWidth)}
                  aria-valuetext={`${Math.round(sidebarWidth)}px`}
                  onPointerDown={handleSidebarOverlayResizePointerDown}
                  onPointerMove={handleSidebarOverlayResizePointerMove}
                  onPointerUp={handleSidebarOverlayResizePointerEnd}
                  onPointerCancel={handleSidebarOverlayResizePointerEnd}
                  onLostPointerCapture={handleSidebarOverlayResizePointerEnd}
                  onKeyDown={handleSidebarOverlayResizeKeyDown}
                >
                  <GripVertical className="h-6 w-3" />
                </button>
              )}
            </aside>

            <main
              ref={mainStageRef}
              className={styles.mainStage}
              tabIndex={-1}
              aria-hidden={isCompactDrawerOpen || isMainStageSnapped ? true : undefined}
              data-snapped={isMainStageSnapped ? 'true' : 'false'}
              onPointerEnter={handleMainStagePointerEnter}
            >
              <div className={styles.mainStageContent} hidden={isMainStageSnapped}>
                {children({
                  navigationLeadingAction: (
                    <Button
                      ref={sidebarTriggerRef}
                      type="button"
                      variant="ghost"
                      size="icon"
                      className={cn(styles.panelToggle, styles.workspaceToggle, styles.workspaceTrigger)}
                      data-pfm-sidebar-toggle="navigation"
                      data-manually-opened={isSidebarOpen && isSidebarManuallyOpened ? 'true' : 'false'}
                      onClick={toggleSidebar}
                      title={isSidebarOpen ? t('simulation2.layout.leftClose') : t('simulation2.layout.leftOpen')}
                      aria-label={isSidebarOpen ? t('simulation2.layout.leftClose') : t('simulation2.layout.leftOpen')}
                      aria-expanded={isSidebarOpen}
                      aria-controls={sidebarPanelId}
                    >
                      <House className={styles.workspaceToggleIcon} aria-hidden="true" />
                      <span className={styles.workspaceToggleLabel}>
                        {t('simulation2.sidebar.workspace')}
                      </span>
                    </Button>
                  ),
                  navigationTrailingActions: (
                    <div className={styles.toolbarCluster}>
                      {!isMobilePresentation && (
                        <div className={styles.toolbarActions}>
                          {toolbarActions}
                        </div>
                      )}
                      {contextPanelEnabled && (
                        <Button
                          ref={contextTriggerRef}
                          type="button"
                          variant="ghost"
                          size="icon"
                          className={cn(styles.panelToggle, styles.contextToggle)}
                          onClick={toggleContextPanel}
                          title={isContextPanelOpen ? t('simulation2.layout.rightClose') : t('simulation2.layout.rightOpen')}
                          aria-label={isContextPanelOpen ? t('simulation2.layout.rightClose') : t('simulation2.layout.rightOpen')}
                          aria-expanded={isContextPanelOpen}
                          aria-controls={contextPanelId}
                          data-pfm-context-toggle="true"
                        >
                          {isContextPanelOpen
                            ? <ChevronsRight className={styles.contextToggleIcon} />
                            : <ChevronsLeft className={styles.contextToggleIcon} />}
                        </Button>
                      )}
                      {isMobilePresentation && (
                        <MobileWorkbenchToolbarMenu>
                          {toolbarActions}
                        </MobileWorkbenchToolbarMenu>
                      )}
                    </div>
                  ),
                  isWorkbenchFullscreen,
                  onToggleWorkbenchFullscreen: toggleWorkbenchFullscreen,
                })}
              </div>
              {isWorkbenchFullscreen && contextPanelEnabled && (
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className={cn(
                    styles.panelToggle,
                    styles.contextToggle,
                    styles.fullscreenContextToggle,
                  )}
                  onClick={toggleContextPanel}
                  title={isContextPanelOpen ? t('simulation2.layout.rightClose') : t('simulation2.layout.rightOpen')}
                  aria-label={isContextPanelOpen ? t('simulation2.layout.rightClose') : t('simulation2.layout.rightOpen')}
                  aria-expanded={isContextPanelOpen}
                  aria-controls={contextPanelId}
                  data-pfm-context-toggle="true"
                >
                  {isContextPanelOpen
                    ? <ChevronsRight className={styles.contextToggleIcon} />
                    : <ChevronsLeft className={styles.contextToggleIcon} />}
                </Button>
              )}
            </main>

            {isContextPanelOpen && !isCompactLayout && (
              <button
                ref={contextResizeHandleRef}
                type="button"
                className={styles.columnResizeHandle}
                title={t('simulation2.layout.rightResize')}
                aria-label={t('simulation2.layout.rightResize')}
                role="separator"
                aria-orientation="vertical"
                aria-valuemin={MIN_CONTEXT_WIDTH}
                aria-valuemax={Math.round(getPanelWidthLimit(
                  'context',
                  false,
                  0,
                ))}
                aria-valuenow={Math.round(contextWidth)}
                aria-valuetext={`${Math.round(contextWidth)}px`}
                onPointerDown={(event) => handlePanelResizePointerDown('context', event)}
                onPointerMove={handlePanelResizePointerMove}
                onPointerUp={handlePanelResizePointerEnd}
                onPointerCancel={handlePanelResizePointerEnd}
                onLostPointerCapture={handlePanelResizePointerEnd}
                onKeyDown={(event) => handlePanelResizeKeyDown('context', event)}
              >
                <GripVertical className="h-6 w-3" />
              </button>
            )}

            {/* Keep visited viewer controls and portal hosts mounted between tabs. */}
            <aside
              id={contextPanelId}
              hidden={!contextPanelEnabled}
              ref={contextPanelRef}
              className={cn(styles.sidePanel, styles.rightPanel)}
              data-open={isContextPanelOpen ? 'true' : 'false'}
              data-layout-ready={isLayoutReady ? 'true' : 'false'}
              role={isCompactLayout && isContextPanelOpen ? 'dialog' : undefined}
              aria-modal={isCompactLayout && isContextPanelOpen ? true : undefined}
              aria-label={isCompactLayout && isContextPanelOpen ? t('simulation2.context.title') : undefined}
              aria-hidden={isCompactLayout && !isContextPanelOpen ? true : undefined}
              tabIndex={-1}
              onKeyDown={event => handleCompactPanelKeyDown('context', event)}
              onTransitionEnd={event => {
                if (
                  event.target === event.currentTarget
                  && event.propertyName === 'transform'
                  && isCompactLayout
                  && isContextPanelOpen
                ) contextCloseRef.current?.focus();
              }}
            >
              <div className={styles.compactPanelHeader} aria-hidden={!isCompactLayout ? true : undefined}>
                <h2 className={styles.compactPanelTitle}>{t('simulation2.context.title')}</h2>
                <Button
                  ref={assignContextCloseRef}
                  type="button"
                  variant="ghost"
                  size="icon"
                  className={cn(styles.panelToggle, styles.contextToggle)}
                  onClick={() => { setIsContextOpen(false); persistPanelOpen('context', false); }}
                  title={t('simulation2.layout.rightClose')}
                  aria-label={t('simulation2.layout.rightClose')}
                  tabIndex={isCompactLayout ? 0 : -1}
                >
                  <ChevronsRight className={styles.contextToggleIcon} />
                </Button>
              </div>
              <div className={styles.panelBody}>{contextPanel}</div>
            </aside>
          </div>
        </div>
      </div>
    </section>
  );
}
