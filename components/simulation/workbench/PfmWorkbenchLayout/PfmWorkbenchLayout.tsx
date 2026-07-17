'use client';

import type { CSSProperties, KeyboardEvent, PointerEvent, ReactNode } from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  GripHorizontal,
  GripVertical,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
} from 'lucide-react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import { useApplyCssVariables } from '@/hooks/useCssVariables';
import { cn } from '@/lib/utils';
import styles from './PfmWorkbenchLayout.module.css';

interface PfmWorkbenchLayoutProps {
  workspaceTitle: string;
  workspaceSubtitle?: string | null;
  sidebarSelectionSignal?: number;
  toolbarActions: ReactNode;
  sidebar: ReactNode;
  contextPanel: ReactNode;
  children: ReactNode;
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
const MAX_SIDEBAR_WIDTH = 520;
const DEFAULT_CONTEXT_WIDTH = 330;
const MIN_CONTEXT_WIDTH = 260;
const MAX_CONTEXT_WIDTH = 560;
const WORKBENCH_MAIN_MIN_WIDTH = 420;
const WORKBENCH_RESIZE_HANDLE_WIDTH = 8;
const WORKBENCH_PANEL_WIDTH_KEYBOARD_STEP = 24;
const MIN_WORKBENCH_HEIGHT = 480;
const MAX_WORKBENCH_HEIGHT = 1800;
const WORKBENCH_HEIGHT_KEYBOARD_STEP = 48;
const DESKTOP_WORKBENCH_HEADER_OFFSET = 56;
const COMPACT_WORKBENCH_MEDIA_QUERY = '(max-width: 1279px)';

function getGlobalHeaderBoundary(): HTMLElement | null {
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

function clampWorkbenchHeight(height: number): number {
  if (!Number.isFinite(height)) return MIN_WORKBENCH_HEIGHT;
  return Math.min(MAX_WORKBENCH_HEIGHT, Math.max(MIN_WORKBENCH_HEIGHT, Math.round(height)));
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
  isSidebarOpen: boolean,
  isContextOpen: boolean,
  sidebarWidth: number,
  contextWidth: number,
) {
  const columns: string[] = [];

  if (isSidebarOpen) {
    columns.push(`${sidebarWidth}px`, `${WORKBENCH_RESIZE_HANDLE_WIDTH}px`);
  }

  columns.push('minmax(0,1fr)');

  if (isContextOpen) {
    columns.push(`${WORKBENCH_RESIZE_HANDLE_WIDTH}px`, `${contextWidth}px`);
  }

  return columns.join(' ');
}

export function PfmWorkbenchLayout({
  workspaceTitle,
  workspaceSubtitle,
  sidebarSelectionSignal = 0,
  toolbarActions,
  sidebar,
  contextPanel,
  children,
}: PfmWorkbenchLayoutProps) {
  const { t } = useOptionalLanguage();
  const workbenchGridRef = useRef<HTMLDivElement | null>(null);
  const workbenchSectionRef = useRef<HTMLElement | null>(null);
  const commandBarRef = useRef<HTMLDivElement | null>(null);
  const mainStageRef = useRef<HTMLElement | null>(null);
  const workspaceTitleRef = useRef<HTMLHeadingElement | null>(null);
  const sidebarTriggerRef = useRef<HTMLButtonElement | null>(null);
  const contextTriggerRef = useRef<HTMLButtonElement | null>(null);
  const sidebarPanelRef = useRef<HTMLElement | null>(null);
  const contextPanelRef = useRef<HTMLElement | null>(null);
  const sidebarCloseRef = useRef<HTMLButtonElement | null>(null);
  const contextCloseRef = useRef<HTMLButtonElement | null>(null);
  const previousIsCompactLayoutRef = useRef<boolean | null>(null);
  const previousSidebarOpenRef = useRef(false);
  const previousContextOpenRef = useRef(false);
  const previousSidebarSelectionSignalRef = useRef(sidebarSelectionSignal);
  const focusWorkspaceAfterSidebarSelectionRef = useRef(false);
  const panelResizeDragRef = useRef<{
    panel: WorkbenchResizablePanel;
    pointerId: number;
    startX: number;
    startWidth: number;
  } | null>(null);
  const workbenchHeightResizeDragRef = useRef<{
    pointerId: number;
    startY: number;
    startHeight: number;
  } | null>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isContextOpen, setIsContextOpen] = useState(true);
  const [sidebarWidth, setSidebarWidth] = useState(DEFAULT_SIDEBAR_WIDTH);
  const [contextWidth, setContextWidth] = useState(DEFAULT_CONTEXT_WIDTH);
  const [workbenchHeight, setWorkbenchHeight] = useState<number | null>(null);
  const [renderedWorkbenchHeight, setRenderedWorkbenchHeight] = useState(0);
  const [availableWorkbenchHeight, setAvailableWorkbenchHeight] = useState(MAX_WORKBENCH_HEIGHT);
  const [renderedGridWidth, setRenderedGridWidth] = useState(0);
  const [isCompactLayout, setIsCompactLayout] = useState(false);
  const [isLayoutReady, setIsLayoutReady] = useState(false);
  const [compactSidebarToggleAnchor, setCompactSidebarToggleAnchor] = useState<CompactSidebarToggleAnchor | null>(null);
  const isCompactDrawerOpen = isCompactLayout && (isSidebarOpen || isContextOpen);
  const assignSidebarCloseRef = useCallback((node: HTMLButtonElement | null) => {
    sidebarCloseRef.current = node;
    if (node && isCompactLayout && isLayoutReady && isSidebarOpen) node.focus();
  }, [isCompactLayout, isLayoutReady, isSidebarOpen]);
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
    getGridTemplateColumns(isSidebarOpen, isContextOpen, sidebarWidth, contextWidth)
  ), [contextWidth, isContextOpen, isSidebarOpen, sidebarWidth]);

  const getPanelWidthLimit = useCallback((panel: WorkbenchResizablePanel) => {
    const gridWidth = renderedGridWidth
      || workbenchGridRef.current?.getBoundingClientRect().width
      || 0;
    const otherPanelWidth = panel === 'sidebar'
      ? (isContextOpen ? contextWidth : 0)
      : (isSidebarOpen ? sidebarWidth : 0);
    const activeHandleCount = Number(isSidebarOpen) + Number(isContextOpen);
    const handleWidth = activeHandleCount * WORKBENCH_RESIZE_HANDLE_WIDTH;
    const availableWidth = gridWidth - otherPanelWidth - handleWidth - WORKBENCH_MAIN_MIN_WIDTH;
    const absoluteMaxWidth = panel === 'sidebar' ? MAX_SIDEBAR_WIDTH : MAX_CONTEXT_WIDTH;
    const minWidth = panel === 'sidebar' ? MIN_SIDEBAR_WIDTH : MIN_CONTEXT_WIDTH;

    if (gridWidth <= 0) return absoluteMaxWidth;

    return Math.max(minWidth, Math.min(absoluteMaxWidth, availableWidth));
  }, [contextWidth, isContextOpen, isSidebarOpen, renderedGridWidth, sidebarWidth]);

  const setPanelWidth = useCallback((panel: WorkbenchResizablePanel, width: number) => {
    if (panel === 'sidebar') {
      setSidebarWidth(clampPanelWidth(width, MIN_SIDEBAR_WIDTH, getPanelWidthLimit('sidebar')));
      return;
    }

    setContextWidth(clampPanelWidth(width, MIN_CONTEXT_WIDTH, getPanelWidthLimit('context')));
  }, [getPanelWidthLimit]);

  const handlePanelResizePointerDown = useCallback((
    panel: WorkbenchResizablePanel,
    event: PointerEvent<HTMLButtonElement>,
  ) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    panelResizeDragRef.current = {
      panel,
      pointerId: event.pointerId,
      startX: event.clientX,
      startWidth: panel === 'sidebar' ? sidebarWidth : contextWidth,
    };
  }, [contextWidth, sidebarWidth]);

  const handlePanelResizePointerMove = useCallback((event: PointerEvent<HTMLButtonElement>) => {
    const dragState = panelResizeDragRef.current;
    if (!dragState || dragState.pointerId !== event.pointerId) return;

    event.preventDefault();
    const deltaX = event.clientX - dragState.startX;
    const nextWidth = dragState.panel === 'sidebar'
      ? dragState.startWidth + deltaX
      : dragState.startWidth - deltaX;
    setPanelWidth(dragState.panel, nextWidth);
  }, [setPanelWidth]);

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

    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      setPanelWidth(panel, currentWidth - (WORKBENCH_PANEL_WIDTH_KEYBOARD_STEP * direction));
      return;
    }

    if (event.key === 'ArrowRight') {
      event.preventDefault();
      setPanelWidth(panel, currentWidth + (WORKBENCH_PANEL_WIDTH_KEYBOARD_STEP * direction));
      return;
    }

    if (event.key === 'Home') {
      event.preventDefault();
      setPanelWidth(panel, panel === 'sidebar' ? MIN_SIDEBAR_WIDTH : MIN_CONTEXT_WIDTH);
      return;
    }

    if (event.key === 'End') {
      event.preventDefault();
      setPanelWidth(panel, getPanelWidthLimit(panel));
    }
  }, [contextWidth, getPanelWidthLimit, setPanelWidth, sidebarWidth]);

  const updateWorkbenchHeight = useCallback((height: number) => {
    setWorkbenchHeight(clampWorkbenchHeight(height));
  }, []);

  const handleWorkbenchHeightPointerDown = useCallback((event: PointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    workbenchHeightResizeDragRef.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startHeight: workbenchSectionRef.current?.getBoundingClientRect().height ?? MIN_WORKBENCH_HEIGHT,
    };
  }, []);

  const handleWorkbenchHeightPointerMove = useCallback((event: PointerEvent<HTMLButtonElement>) => {
    const dragState = workbenchHeightResizeDragRef.current;
    if (!dragState || dragState.pointerId !== event.pointerId) return;

    event.preventDefault();
    updateWorkbenchHeight(dragState.startHeight + event.clientY - dragState.startY);
  }, [updateWorkbenchHeight]);

  const handleWorkbenchHeightPointerEnd = useCallback((event: PointerEvent<HTMLButtonElement>) => {
    const dragState = workbenchHeightResizeDragRef.current;
    if (!dragState || dragState.pointerId !== event.pointerId) return;

    workbenchHeightResizeDragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }, []);

  const handleWorkbenchHeightKeyDown = useCallback((event: KeyboardEvent<HTMLButtonElement>) => {
    const currentHeight = workbenchSectionRef.current?.getBoundingClientRect().height
      ?? workbenchHeight
      ?? MIN_WORKBENCH_HEIGHT;

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      updateWorkbenchHeight(currentHeight - WORKBENCH_HEIGHT_KEYBOARD_STEP);
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      updateWorkbenchHeight(currentHeight + WORKBENCH_HEIGHT_KEYBOARD_STEP);
      return;
    }

    if (event.key === 'Home') {
      event.preventDefault();
      updateWorkbenchHeight(MIN_WORKBENCH_HEIGHT);
      return;
    }

    if (event.key === 'End') {
      event.preventDefault();
      updateWorkbenchHeight(MAX_WORKBENCH_HEIGHT);
    }
  }, [updateWorkbenchHeight, workbenchHeight]);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') {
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
        previousSidebarOpenRef.current = false;
        previousContextOpenRef.current = false;
        if (nextIsCompactLayout) {
          const shouldRestoreSidebarFocus = activeElement instanceof HTMLElement
            && sidebarPanelRef.current?.contains(activeElement);
          const shouldRestoreContextFocus = activeElement instanceof HTMLElement
            && contextPanelRef.current?.contains(activeElement);

          setIsSidebarOpen(false);
          setIsContextOpen(false);
          if (shouldRestoreSidebarFocus) {
            requestAnimationFrame(() => sidebarTriggerRef.current?.focus());
          } else if (shouldRestoreContextFocus) {
            requestAnimationFrame(() => contextTriggerRef.current?.focus());
          }
        } else {
          setIsSidebarOpen(true);
          setIsContextOpen(true);
          if (activeElement === sidebarCloseRef.current) {
            requestAnimationFrame(() => sidebarTriggerRef.current?.focus());
          } else if (activeElement === contextCloseRef.current) {
            requestAnimationFrame(() => contextTriggerRef.current?.focus());
          }
        }
        previousIsCompactLayoutRef.current = nextIsCompactLayout;
      }
    };
    const handleMediaChange = (event: MediaQueryListEvent) => {
      syncLayoutMode(event.matches);
    };
    syncLayoutMode(mediaQuery.matches);
    mediaQuery.addEventListener('change', handleMediaChange);

    return () => {
      mediaQuery.removeEventListener('change', handleMediaChange);
    };
  }, []);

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
    if (!isCompactLayout || !isLayoutReady || !isSidebarOpen) return undefined;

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
  }, [captureCompactSidebarToggleAnchor, isCompactLayout, isLayoutReady, isSidebarOpen]);

  useEffect(() => {
    const commandBar = commandBarRef.current;
    if (!commandBar) return;

    const appHeader = document.querySelector<HTMLElement>('.pfm-workbench-header');
    const backgroundElements = [commandBar, appHeader, mainStageRef.current]
      .filter((element): element is HTMLElement => !!element);
    const inactiveDrawerPanels = [
      isSidebarOpen ? contextPanelRef.current : null,
      isContextOpen ? sidebarPanelRef.current : null,
    ].filter((element): element is HTMLElement => !!element);
    backgroundElements.forEach(element => {
      element.toggleAttribute('inert', isCompactDrawerOpen);
      if (isCompactDrawerOpen) {
        element.setAttribute('aria-hidden', 'true');
        element.setAttribute('data-pfm-drawer-inert', 'true');
      } else {
        element.removeAttribute('aria-hidden');
        element.removeAttribute('data-pfm-drawer-inert');
      }
    });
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
      backgroundElements.forEach(element => {
        element.removeAttribute('inert');
        element.removeAttribute('aria-hidden');
        element.removeAttribute('data-pfm-drawer-inert');
      });
      inactiveDrawerPanels.forEach(element => element.removeAttribute('inert'));
      root.style.overflow = previousRootOverflow;
      root.style.overscrollBehavior = previousRootOverscrollBehavior;
      document.body.style.overflow = previousBodyOverflow;
      document.body.style.overscrollBehavior = previousBodyOverscrollBehavior;
      document.body.style.paddingRight = previousBodyPaddingRight;
    };
  }, [isCompactDrawerOpen, isContextOpen, isSidebarOpen]);

  useEffect(() => {
    const grid = workbenchGridRef.current;
    if (!grid || !isLayoutReady || isCompactLayout) return undefined;

    const reconcilePanelWidths = () => {
      const gridWidth = grid.getBoundingClientRect().width;
      if (gridWidth <= 0) return;
      const roundedGridWidth = Math.round(gridWidth);
      setRenderedGridWidth(current => current === roundedGridWidth ? current : roundedGridWidth);

      const activeHandleCount = Number(isSidebarOpen) + Number(isContextOpen);
      const panelBudget = Math.max(
        0,
        gridWidth - WORKBENCH_MAIN_MIN_WIDTH - (activeHandleCount * WORKBENCH_RESIZE_HANDLE_WIDTH),
      );

      if (isSidebarOpen && isContextOpen) {
        const nextSidebarWidth = clampPanelWidth(
          sidebarWidth,
          MIN_SIDEBAR_WIDTH,
          Math.min(MAX_SIDEBAR_WIDTH, panelBudget - MIN_CONTEXT_WIDTH),
        );
        const nextContextWidth = clampPanelWidth(
          contextWidth,
          MIN_CONTEXT_WIDTH,
          Math.min(MAX_CONTEXT_WIDTH, panelBudget - nextSidebarWidth),
        );
        if (nextSidebarWidth !== sidebarWidth) setSidebarWidth(nextSidebarWidth);
        if (nextContextWidth !== contextWidth) setContextWidth(nextContextWidth);
        return;
      }

      if (isSidebarOpen) {
        const nextSidebarWidth = clampPanelWidth(
          sidebarWidth,
          MIN_SIDEBAR_WIDTH,
          Math.min(MAX_SIDEBAR_WIDTH, panelBudget),
        );
        if (nextSidebarWidth !== sidebarWidth) setSidebarWidth(nextSidebarWidth);
      }

      if (isContextOpen) {
        const nextContextWidth = clampPanelWidth(
          contextWidth,
          MIN_CONTEXT_WIDTH,
          Math.min(MAX_CONTEXT_WIDTH, panelBudget),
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
    isSidebarOpen,
    sidebarWidth,
  ]);

  useEffect(() => {
    const updateAvailableWorkbenchHeight = () => {
      const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
      const nextHeight = Math.max(
        0,
        Math.min(MAX_WORKBENCH_HEIGHT, Math.round(viewportHeight - DESKTOP_WORKBENCH_HEADER_OFFSET)),
      );
      setAvailableWorkbenchHeight(current => current === nextHeight ? current : nextHeight);
    };

    updateAvailableWorkbenchHeight();
    window.addEventListener('resize', updateAvailableWorkbenchHeight);
    window.visualViewport?.addEventListener('resize', updateAvailableWorkbenchHeight);

    return () => {
      window.removeEventListener('resize', updateAvailableWorkbenchHeight);
      window.visualViewport?.removeEventListener('resize', updateAvailableWorkbenchHeight);
    };
  }, []);

  useEffect(() => {
    const section = workbenchSectionRef.current;
    if (!section) return undefined;

    const reportHeight = (height: number) => {
      const roundedHeight = Math.max(0, Math.round(height));
      setRenderedWorkbenchHeight(current => current === roundedHeight ? current : roundedHeight);
    };
    const reportSectionRect = () => reportHeight(section.getBoundingClientRect().height);
    reportSectionRect();

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', reportSectionRect);
      return () => window.removeEventListener('resize', reportSectionRect);
    }

    const observer = new ResizeObserver(entries => {
      const entry = entries[0];
      if (entry) reportHeight(entry.contentRect.height);
    });
    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!isCompactLayout || !isLayoutReady) return;

    let focusTimer: number | null = null;
    if (isSidebarOpen && !previousSidebarOpenRef.current) {
      focusTimer = window.setTimeout(() => {
        if (sidebarPanelRef.current?.dataset.open === 'true') sidebarCloseRef.current?.focus();
      }, 220);
    } else if (!isSidebarOpen && previousSidebarOpenRef.current) {
      if (focusWorkspaceAfterSidebarSelectionRef.current) {
        focusWorkspaceAfterSidebarSelectionRef.current = false;
        workspaceTitleRef.current?.focus();
      } else {
        sidebarTriggerRef.current?.focus();
      }
    }
    previousSidebarOpenRef.current = isSidebarOpen;

    return () => {
      if (focusTimer !== null) window.clearTimeout(focusTimer);
    };
  }, [isCompactLayout, isLayoutReady, isSidebarOpen]);

  useEffect(() => {
    if (previousSidebarSelectionSignalRef.current === sidebarSelectionSignal) return;
    previousSidebarSelectionSignalRef.current = sidebarSelectionSignal;
    if (!isCompactLayout || !isLayoutReady || !isSidebarOpen) return;

    focusWorkspaceAfterSidebarSelectionRef.current = true;
    setIsSidebarOpen(false);
  }, [isCompactLayout, isLayoutReady, isSidebarOpen, sidebarSelectionSignal]);

  useEffect(() => {
    if (!isCompactLayout || !isLayoutReady) return;

    let focusTimer: number | null = null;
    if (isContextOpen && !previousContextOpenRef.current) {
      focusTimer = window.setTimeout(() => {
        if (contextPanelRef.current?.dataset.open === 'true') contextCloseRef.current?.focus();
      }, 220);
    } else if (!isContextOpen && previousContextOpenRef.current) {
      contextTriggerRef.current?.focus();
    }
    previousContextOpenRef.current = isContextOpen;

    return () => {
      if (focusTimer !== null) window.clearTimeout(focusTimer);
    };
  }, [isCompactLayout, isContextOpen, isLayoutReady]);

  const toggleSidebar = useCallback(() => {
    if (isCompactLayout) {
      setIsContextOpen(false);
      if (!isSidebarOpen) captureCompactSidebarToggleAnchor();
    }
    setIsSidebarOpen(open => !open);
  }, [captureCompactSidebarToggleAnchor, isCompactLayout, isSidebarOpen]);

  const toggleContextPanel = useCallback(() => {
    if (isCompactLayout) setIsSidebarOpen(false);
    setIsContextOpen(open => !open);
  }, [isCompactLayout]);

  const closeCompactDrawers = useCallback(() => {
    setIsSidebarOpen(false);
    setIsContextOpen(false);
  }, []);

  const handleCompactPanelKeyDown = useCallback((
    panel: 'sidebar' | 'context',
    event: KeyboardEvent<HTMLElement>,
  ) => {
    if (!isCompactLayout) return;

    const panelElement = panel === 'sidebar' ? sidebarPanelRef.current : contextPanelRef.current;
    if (!panelElement?.contains(document.activeElement)) return;

    if (event.key === 'Escape' && !event.defaultPrevented) {
      event.preventDefault();
      if (panel === 'sidebar') setIsSidebarOpen(false);
      else setIsContextOpen(false);
      return;
    }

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
  }, [isCompactLayout]);

  const workbenchVariables = useMemo(() => ({
    '--pfm-workbench-height': workbenchHeight === null ? null : `${workbenchHeight}px`,
    '--workbench-grid-columns': gridTemplateColumns,
  }), [gridTemplateColumns, workbenchHeight]);

  useApplyCssVariables(workbenchSectionRef, workbenchVariables);

  const compactSidebarHeaderStyle = useMemo<CSSProperties | undefined>(() => {
    if (!isCompactLayout || !compactSidebarToggleAnchor) return undefined;
    return {
      minHeight: Math.max(
        52,
        compactSidebarToggleAnchor.insetBlockStart + compactSidebarToggleAnchor.height + 8,
      ),
    };
  }, [compactSidebarToggleAnchor, isCompactLayout]);
  const compactSidebarToggleStyle = useMemo<CSSProperties | undefined>(() => {
    if (!isCompactLayout || !compactSidebarToggleAnchor) return undefined;
    return {
      position: 'absolute',
      insetInlineStart: compactSidebarToggleAnchor.insetInlineStart,
      insetBlockStart: compactSidebarToggleAnchor.insetBlockStart,
      width: compactSidebarToggleAnchor.width,
      height: compactSidebarToggleAnchor.height,
    };
  }, [compactSidebarToggleAnchor, isCompactLayout]);

  return (
    <section
      ref={workbenchSectionRef}
      className={styles.workbenchSection}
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
            ref={commandBarRef}
            className={styles.commandBar}
            data-pfm-command-bar="true"
            data-drawer-open={isCompactDrawerOpen ? 'true' : 'false'}
          >
            <div className={styles.workspaceIdentity}>
              <Button
                ref={sidebarTriggerRef}
                type="button"
                variant="ghost"
                size="icon"
                className={styles.panelToggle}
                data-pfm-sidebar-toggle="command"
                onClick={toggleSidebar}
                title={isSidebarOpen ? t('simulation2.layout.leftClose') : t('simulation2.layout.leftOpen')}
                aria-label={isSidebarOpen ? t('simulation2.layout.leftClose') : t('simulation2.layout.leftOpen')}
                aria-expanded={isSidebarOpen}
                aria-controls="pfm-workbench-sidebar"
              >
                {isSidebarOpen ? <PanelLeftClose className="h-4 w-4" /> : <PanelLeftOpen className="h-4 w-4" />}
              </Button>
              <div className={styles.workspaceHeading}>
                <h1
                  ref={workspaceTitleRef}
                  className={styles.workspaceTitle}
                  title={workspaceTitle}
                  tabIndex={-1}
                >
                  {workspaceTitle}
                </h1>
                {workspaceSubtitle && (
                  <p className={styles.workspaceSubtitle}>
                    {workspaceSubtitle}
                  </p>
                )}
              </div>
            </div>

            <div className={styles.toolbarCluster}>
              <div className={styles.toolbarActions}>
                {toolbarActions}
              </div>
              <Button
                ref={contextTriggerRef}
                type="button"
                variant="ghost"
                size="icon"
                className={styles.panelToggle}
                onClick={toggleContextPanel}
                title={isContextOpen ? t('simulation2.layout.rightClose') : t('simulation2.layout.rightOpen')}
                aria-label={isContextOpen ? t('simulation2.layout.rightClose') : t('simulation2.layout.rightOpen')}
                aria-expanded={isContextOpen}
                aria-controls="pfm-workbench-context"
              >
                {isContextOpen ? <PanelRightClose className="h-4 w-4" /> : <PanelRightOpen className="h-4 w-4" />}
              </Button>
            </div>
          </div>

          <div
            ref={workbenchGridRef}
            className={styles.workbenchGrid}
            data-drawer-open={isCompactDrawerOpen ? 'true' : 'false'}
          >
            <aside
              id="pfm-workbench-sidebar"
              ref={sidebarPanelRef}
              className={cn(styles.sidePanel, styles.leftPanel)}
              data-open={isSidebarOpen ? 'true' : 'false'}
              data-layout-ready={isLayoutReady ? 'true' : 'false'}
              role={isCompactLayout && isSidebarOpen ? 'dialog' : undefined}
              aria-modal={isCompactLayout && isSidebarOpen ? true : undefined}
              aria-label={isCompactLayout && isSidebarOpen ? t('simulation2.sidebar.workspace') : undefined}
              aria-hidden={isCompactLayout && !isSidebarOpen ? true : undefined}
              tabIndex={-1}
              onKeyDown={event => handleCompactPanelKeyDown('sidebar', event)}
              onTransitionEnd={event => {
                if (
                  event.target === event.currentTarget
                  && event.propertyName === 'transform'
                  && isCompactLayout
                  && isSidebarOpen
                ) sidebarCloseRef.current?.focus();
              }}
            >
              <div
                className={cn(styles.compactPanelHeader, styles.leftCompactPanelHeader)}
                style={compactSidebarHeaderStyle}
                aria-hidden={!isCompactLayout ? true : undefined}
              >
                <Button
                  ref={assignSidebarCloseRef}
                  type="button"
                  variant="ghost"
                  size="icon"
                  className={cn('h-11 w-11 shrink-0', styles.panelToggle)}
                  data-pfm-sidebar-toggle="drawer"
                  style={compactSidebarToggleStyle}
                  onClick={() => setIsSidebarOpen(false)}
                  title={t('simulation2.layout.leftClose')}
                  aria-label={t('simulation2.layout.leftClose')}
                  tabIndex={isCompactLayout ? 0 : -1}
                >
                  <PanelLeftClose className="h-4 w-4" />
                </Button>
              </div>
              <div className={styles.panelBody}>{sidebar}</div>
            </aside>

            {isSidebarOpen && !isCompactLayout && (
              <button
                type="button"
                className={styles.columnResizeHandle}
                title={t('simulation2.layout.leftResize')}
                aria-label={t('simulation2.layout.leftResize')}
                role="separator"
                aria-orientation="vertical"
                aria-valuemin={MIN_SIDEBAR_WIDTH}
                aria-valuemax={Math.round(getPanelWidthLimit('sidebar'))}
                aria-valuenow={Math.round(sidebarWidth)}
                aria-valuetext={`${Math.round(sidebarWidth)}px`}
                onPointerDown={(event) => handlePanelResizePointerDown('sidebar', event)}
                onPointerMove={handlePanelResizePointerMove}
                onPointerUp={handlePanelResizePointerEnd}
                onPointerCancel={handlePanelResizePointerEnd}
                onLostPointerCapture={handlePanelResizePointerEnd}
                onKeyDown={(event) => handlePanelResizeKeyDown('sidebar', event)}
              >
                <GripVertical className="h-6 w-3" />
              </button>
            )}

            <main
              ref={mainStageRef}
              className={styles.mainStage}
              aria-hidden={isCompactDrawerOpen ? true : undefined}
            >
              {children}
            </main>

            {isContextOpen && !isCompactLayout && (
              <button
                type="button"
                className={styles.columnResizeHandle}
                title={t('simulation2.layout.rightResize')}
                aria-label={t('simulation2.layout.rightResize')}
                role="separator"
                aria-orientation="vertical"
                aria-valuemin={MIN_CONTEXT_WIDTH}
                aria-valuemax={Math.round(getPanelWidthLimit('context'))}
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

            <aside
              id="pfm-workbench-context"
              ref={contextPanelRef}
              className={cn(styles.sidePanel, styles.rightPanel)}
              data-open={isContextOpen ? 'true' : 'false'}
              data-layout-ready={isLayoutReady ? 'true' : 'false'}
              role={isCompactLayout && isContextOpen ? 'dialog' : undefined}
              aria-modal={isCompactLayout && isContextOpen ? true : undefined}
              aria-label={isCompactLayout && isContextOpen ? t('simulation2.context.title') : undefined}
              aria-hidden={isCompactLayout && !isContextOpen ? true : undefined}
              tabIndex={-1}
              onKeyDown={event => handleCompactPanelKeyDown('context', event)}
              onTransitionEnd={event => {
                if (
                  event.target === event.currentTarget
                  && event.propertyName === 'transform'
                  && isCompactLayout
                  && isContextOpen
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
                  className={cn('h-11 w-11 shrink-0', styles.panelToggle)}
                  onClick={() => setIsContextOpen(false)}
                  title={t('simulation2.layout.rightClose')}
                  aria-label={t('simulation2.layout.rightClose')}
                  tabIndex={isCompactLayout ? 0 : -1}
                >
                  <PanelRightClose className="h-4 w-4" />
                </Button>
              </div>
              <div className={styles.panelBody}>{contextPanel}</div>
            </aside>
          </div>
        </div>

        <button
          type="button"
          className={styles.heightResizeHandle}
          title={t('simulation2.layout.heightResize')}
          aria-label={t('simulation2.layout.heightResize')}
          role="separator"
          aria-orientation="horizontal"
          aria-valuemin={workbenchHeight === null ? 0 : Math.min(MIN_WORKBENCH_HEIGHT, availableWorkbenchHeight)}
          aria-valuemax={availableWorkbenchHeight}
          aria-valuenow={Math.min(
            renderedWorkbenchHeight || workbenchHeight || availableWorkbenchHeight,
            availableWorkbenchHeight,
          )}
          aria-valuetext={workbenchHeight === null
            ? t('simulation2.layout.heightAuto')
            : `${renderedWorkbenchHeight || workbenchHeight}px`}
          onPointerDown={handleWorkbenchHeightPointerDown}
          onPointerMove={handleWorkbenchHeightPointerMove}
          onPointerUp={handleWorkbenchHeightPointerEnd}
          onPointerCancel={handleWorkbenchHeightPointerEnd}
          onLostPointerCapture={handleWorkbenchHeightPointerEnd}
          onKeyDown={handleWorkbenchHeightKeyDown}
        >
          <GripHorizontal className="h-3 w-8" />
        </button>
      </div>
    </section>
  );
}
