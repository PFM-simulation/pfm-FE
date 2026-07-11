'use client';

import type { KeyboardEvent, PointerEvent, ReactNode } from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { Sheet, SheetClose, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { useApplyCssVariables } from '@/hooks/useCssVariables';
import { cn } from '@/lib/utils';
import styles from './PfmWorkbenchLayout.module.css';

interface PfmWorkbenchLayoutProps {
  workspaceTitle: string;
  workspaceSubtitle?: string | null;
  toolbarActions: ReactNode;
  sidebar: ReactNode;
  contextPanel: ReactNode;
  children: ReactNode;
}

type WorkbenchResizablePanel = 'sidebar' | 'context';

const DEFAULT_SIDEBAR_WIDTH = 300;
const MIN_SIDEBAR_WIDTH = 240;
const MAX_SIDEBAR_WIDTH = 520;
const DEFAULT_CONTEXT_WIDTH = 330;
const MIN_CONTEXT_WIDTH = 260;
const MAX_CONTEXT_WIDTH = 560;
const WORKBENCH_MAIN_MIN_WIDTH = 420;
const WORKBENCH_RESIZE_HANDLE_WIDTH = 8;
const WORKBENCH_PANEL_WIDTH_KEYBOARD_STEP = 24;
const DEFAULT_WORKBENCH_HEIGHT = 980;
const MIN_WORKBENCH_HEIGHT = 680;
const MAX_WORKBENCH_HEIGHT = 1800;
const WORKBENCH_HEIGHT_KEYBOARD_STEP = 48;
const COMPACT_WORKBENCH_MEDIA_QUERY = '(max-width: 1279px)';

function clampPanelWidth(width: number, minWidth: number, maxWidth: number): number {
  return Math.min(Math.max(width, minWidth), Math.max(minWidth, maxWidth));
}

function clampWorkbenchHeight(height: number): number {
  if (!Number.isFinite(height)) return DEFAULT_WORKBENCH_HEIGHT;
  return Math.min(MAX_WORKBENCH_HEIGHT, Math.max(MIN_WORKBENCH_HEIGHT, Math.round(height)));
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
  toolbarActions,
  sidebar,
  contextPanel,
  children,
}: PfmWorkbenchLayoutProps) {
  const { t } = useOptionalLanguage();
  const workbenchGridRef = useRef<HTMLDivElement | null>(null);
  const workbenchSectionRef = useRef<HTMLElement | null>(null);
  const sidebarTriggerRef = useRef<HTMLButtonElement | null>(null);
  const contextTriggerRef = useRef<HTMLButtonElement | null>(null);
  const previousIsCompactLayoutRef = useRef<boolean | null>(null);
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
  const [workbenchHeight, setWorkbenchHeight] = useState(DEFAULT_WORKBENCH_HEIGHT);
  const [isCompactLayout, setIsCompactLayout] = useState(false);

  const gridTemplateColumns = useMemo(() => (
    getGridTemplateColumns(isSidebarOpen, isContextOpen, sidebarWidth, contextWidth)
  ), [contextWidth, isContextOpen, isSidebarOpen, sidebarWidth]);

  const getPanelWidthLimit = useCallback((panel: WorkbenchResizablePanel) => {
    const gridWidth = workbenchGridRef.current?.getBoundingClientRect().width ?? 0;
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
  }, [contextWidth, isContextOpen, isSidebarOpen, sidebarWidth]);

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
      startHeight: workbenchHeight,
    };
  }, [workbenchHeight]);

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
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      updateWorkbenchHeight(workbenchHeight - WORKBENCH_HEIGHT_KEYBOARD_STEP);
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      updateWorkbenchHeight(workbenchHeight + WORKBENCH_HEIGHT_KEYBOARD_STEP);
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
      updateWorkbenchHeight(Math.max(DEFAULT_WORKBENCH_HEIGHT, window.innerHeight - 24));

      return;
    }

    const mediaQuery = window.matchMedia(COMPACT_WORKBENCH_MEDIA_QUERY);
    const getAdaptiveHeight = () => (
      mediaQuery.matches
        ? Math.max(MIN_WORKBENCH_HEIGHT, window.innerHeight - 88)
        : Math.max(DEFAULT_WORKBENCH_HEIGHT, window.innerHeight - 24)
    );
    const syncLayoutMode = (nextIsCompactLayout: boolean) => {
      setIsCompactLayout(nextIsCompactLayout);

      if (previousIsCompactLayoutRef.current !== nextIsCompactLayout) {
        if (nextIsCompactLayout) {
          setIsSidebarOpen(false);
          setIsContextOpen(false);
        } else {
          setIsSidebarOpen(true);
          setIsContextOpen(true);
        }
        previousIsCompactLayoutRef.current = nextIsCompactLayout;
      }

      updateWorkbenchHeight(getAdaptiveHeight());
    };
    const handleMediaChange = (event: MediaQueryListEvent) => {
      syncLayoutMode(event.matches);
    };
    const handleResize = () => {
      updateWorkbenchHeight(getAdaptiveHeight());
    };

    syncLayoutMode(mediaQuery.matches);
    mediaQuery.addEventListener('change', handleMediaChange);
    window.addEventListener('resize', handleResize);

    return () => {
      mediaQuery.removeEventListener('change', handleMediaChange);
      window.removeEventListener('resize', handleResize);
    };
  }, [updateWorkbenchHeight]);

  const workbenchVariables = useMemo(() => ({
    '--pfm-workbench-height': `${workbenchHeight}px`,
    '--workbench-grid-columns': gridTemplateColumns,
  }), [gridTemplateColumns, workbenchHeight]);

  useApplyCssVariables(workbenchSectionRef, workbenchVariables);

  return (
    <section
      ref={workbenchSectionRef}
      className={cn('overflow-visible bg-[#f7f9fc] px-3 py-3 text-slate-900 sm:px-4 lg:px-5', styles.workbenchSection)}
    >
      <div className="mx-auto flex h-full w-full max-w-[min(118rem,calc(100vw-1rem))] flex-col gap-1.5">
        <div className="grid min-h-12 shrink-0 grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 shadow-sm sm:flex sm:items-center sm:justify-between sm:gap-3 md:px-4">
          <div className="flex min-w-0 items-center gap-2">
            <Button
              ref={sidebarTriggerRef}
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 shrink-0 text-slate-600 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
              onClick={() => setIsSidebarOpen(open => !open)}
              title={isSidebarOpen ? t('simulation2.layout.leftClose') : t('simulation2.layout.leftOpen')}
              aria-label={isSidebarOpen ? t('simulation2.layout.leftClose') : t('simulation2.layout.leftOpen')}
            >
              {isSidebarOpen ? <PanelLeftClose className="h-4 w-4" /> : <PanelLeftOpen className="h-4 w-4" />}
            </Button>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-semibold text-slate-950 md:text-base">
                {workspaceTitle}
              </h1>
              {workspaceSubtitle && (
                <p className="truncate text-[11px] text-slate-500">
                  {workspaceSubtitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex min-w-0 items-center justify-end gap-1.5 overflow-x-auto sm:w-auto sm:shrink-0 sm:overflow-visible">
            {toolbarActions}
            <Button
              ref={contextTriggerRef}
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 shrink-0 text-slate-600 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
              onClick={() => setIsContextOpen(open => !open)}
              title={isContextOpen ? t('simulation2.layout.rightClose') : t('simulation2.layout.rightOpen')}
              aria-label={isContextOpen ? t('simulation2.layout.rightClose') : t('simulation2.layout.rightOpen')}
            >
              {isContextOpen ? <PanelRightClose className="h-4 w-4" /> : <PanelRightOpen className="h-4 w-4" />}
            </Button>
          </div>
        </div>

        <div
          ref={workbenchGridRef}
          className={cn(
            'relative isolate grid min-h-0 flex-1 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm max-xl:overflow-y-auto',
            'max-xl:grid-cols-1',
            styles.workbenchGrid,
          )}
        >
          {isSidebarOpen && !isCompactLayout && (
            <aside className="relative z-0 h-full min-h-0 overflow-hidden border-r border-slate-200 bg-white max-xl:hidden">
              {sidebar}
            </aside>
          )}

          {isSidebarOpen && !isCompactLayout && (
            <button
              type="button"
              className="relative z-20 hidden h-full w-2 cursor-col-resize touch-none items-center justify-center border-r border-slate-200 bg-slate-50 text-slate-400 transition-colors hover:bg-blue-50 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary xl:flex"
              title={t('simulation2.layout.leftResize')}
              aria-label={t('simulation2.layout.leftResize')}
              role="separator"
              aria-orientation="vertical"
              aria-valuemin={MIN_SIDEBAR_WIDTH}
              aria-valuemax={MAX_SIDEBAR_WIDTH}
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

          <main className="relative z-0 h-full min-h-0 min-w-0 overflow-hidden bg-[#f7f9fc]">
            {children}
          </main>

          {isContextOpen && !isCompactLayout && (
            <button
              type="button"
              className="relative z-20 hidden h-full w-2 cursor-col-resize touch-none items-center justify-center border-l border-slate-200 bg-slate-50 text-slate-400 transition-colors hover:bg-blue-50 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary xl:flex"
              title={t('simulation2.layout.rightResize')}
              aria-label={t('simulation2.layout.rightResize')}
              role="separator"
              aria-orientation="vertical"
              aria-valuemin={MIN_CONTEXT_WIDTH}
              aria-valuemax={MAX_CONTEXT_WIDTH}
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

          {isContextOpen && !isCompactLayout && (
            <aside className="relative z-0 h-full min-h-0 overflow-hidden border-l border-slate-200 bg-white max-xl:hidden">
              {contextPanel}
            </aside>
          )}
        </div>

        {isCompactLayout && (
          <>
            <Sheet open={isSidebarOpen} onOpenChange={setIsSidebarOpen}>
              <SheetContent
                side="left"
                aria-describedby={undefined}
                className="flex w-[calc(100vw-2rem)] max-w-full flex-col gap-0 overflow-hidden p-0 sm:w-[23rem] sm:max-w-none md:w-[28rem] [&>button]:hidden"
                overlayClassName="bg-slate-950/45"
                onCloseAutoFocus={(event) => {
                  event.preventDefault();
                  sidebarTriggerRef.current?.focus();
                }}
              >
                <div className="flex h-12 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-2">
                  <SheetTitle className="truncate px-2 text-sm font-semibold text-slate-950">
                    {t('simulation2.sidebar.workspace')}
                  </SheetTitle>
                  <SheetClose asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-11 w-11 shrink-0 text-slate-600 md:h-11 md:w-11"
                      title={t('simulation2.layout.leftClose')}
                      aria-label={t('simulation2.layout.leftClose')}
                    >
                      <PanelLeftClose className="h-4 w-4" />
                    </Button>
                  </SheetClose>
                </div>
                <div className="min-h-0 flex-1 overflow-hidden">
                  {sidebar}
                </div>
              </SheetContent>
            </Sheet>

            <Sheet open={isContextOpen} onOpenChange={setIsContextOpen}>
              <SheetContent
                side="right"
                aria-describedby={undefined}
                className="flex w-[calc(100vw-2rem)] max-w-full flex-col gap-0 overflow-hidden p-0 sm:w-[24rem] sm:max-w-none md:w-[32rem] [&>button]:hidden"
                overlayClassName="bg-slate-950/45"
                onCloseAutoFocus={(event) => {
                  event.preventDefault();
                  contextTriggerRef.current?.focus();
                }}
              >
                <div className="flex h-12 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-2">
                  <SheetTitle className="truncate px-2 text-sm font-semibold text-slate-950">
                    {t('simulation2.context.title')}
                  </SheetTitle>
                  <SheetClose asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-11 w-11 shrink-0 text-slate-600 md:h-11 md:w-11"
                      title={t('simulation2.layout.rightClose')}
                      aria-label={t('simulation2.layout.rightClose')}
                    >
                      <PanelRightClose className="h-4 w-4" />
                    </Button>
                  </SheetClose>
                </div>
                <div className="min-h-0 flex-1 overflow-hidden">
                  {contextPanel}
                </div>
              </SheetContent>
            </Sheet>
          </>
        )}

        <button
          type="button"
          className="relative z-30 hidden h-5 w-full shrink-0 cursor-row-resize touch-none items-center justify-center rounded-md border border-slate-200 bg-slate-100 text-slate-500 shadow-sm transition-colors hover:bg-blue-50 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary xl:flex"
          title={t('simulation2.layout.heightResize')}
          aria-label={t('simulation2.layout.heightResize')}
          role="separator"
          aria-orientation="horizontal"
          aria-valuemin={MIN_WORKBENCH_HEIGHT}
          aria-valuemax={MAX_WORKBENCH_HEIGHT}
          aria-valuenow={workbenchHeight}
          aria-valuetext={`${workbenchHeight}px`}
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
