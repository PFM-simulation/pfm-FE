'use client';

import type {
  CSSProperties,
  KeyboardEvent,
  PointerEvent,
  ReactNode,
} from 'react';
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import { ChevronDown, ChevronUp, GripHorizontal } from 'lucide-react';

import { cn } from '@/lib/utils';
import styles from './WorkbenchBottomPanel.module.css';
import { usePersistentWorkbenchSize } from './usePersistentWorkbenchSize';

interface WorkbenchBottomPanelProps {
  title: ReactNode;
  children: ReactNode;
  resizeAriaLabel: string;
  open?: boolean;
  defaultOpen?: boolean;
  initialHeight?: number;
  minHeight?: number;
  maxHeight?: number;
  keyboardResizeStep?: number;
  headerActions?: ReactNode;
  className?: string;
  contentClassName?: string;
  onOpenChange?: (isOpen: boolean) => void;
}

type BottomPanelStyle = CSSProperties & {
  '--workbench-bottom-panel-height': string;
};

interface PanelResizeDragState {
  pointerId: number;
  startY: number;
  startHeight: number;
}

const DEFAULT_PANEL_HEIGHT = 280;
const DEFAULT_MIN_PANEL_HEIGHT = 160;
const DEFAULT_MAX_PANEL_HEIGHT = 720;
const DEFAULT_KEYBOARD_RESIZE_STEP = 24;
const MIN_REMAINING_WORKSPACE_HEIGHT = 160;

function clampHeight(height: number, minHeight: number, maxHeight: number): number {
  return Math.min(Math.max(Math.round(height), minHeight), maxHeight);
}

function normalizePositiveSize(value: number | undefined, fallback: number): number {
  if (value === undefined || !Number.isFinite(value) || value <= 0) return fallback;
  return Math.round(value);
}

/**
 * VS Code-style bottom workbench panel with mounted content, disclosure state,
 * and an accessible horizontal resize separator.
 */
export function WorkbenchBottomPanel({
  title,
  children,
  resizeAriaLabel,
  open,
  defaultOpen = false,
  initialHeight = DEFAULT_PANEL_HEIGHT,
  minHeight: requestedMinHeight = DEFAULT_MIN_PANEL_HEIGHT,
  maxHeight: requestedMaxHeight = DEFAULT_MAX_PANEL_HEIGHT,
  keyboardResizeStep: requestedKeyboardResizeStep = DEFAULT_KEYBOARD_RESIZE_STEP,
  headerActions,
  className,
  contentClassName,
  onOpenChange,
}: WorkbenchBottomPanelProps) {
  const panelRef = useRef<HTMLElement | null>(null);
  const resizeDragRef = useRef<PanelResizeDragState | null>(null);
  const contentId = useId();
  const triggerId = useId();
  const minHeight = normalizePositiveSize(requestedMinHeight, DEFAULT_MIN_PANEL_HEIGHT);
  const maxHeight = Math.max(
    minHeight,
    normalizePositiveSize(requestedMaxHeight, DEFAULT_MAX_PANEL_HEIGHT),
  );
  const keyboardResizeStep = normalizePositiveSize(
    requestedKeyboardResizeStep,
    DEFAULT_KEYBOARD_RESIZE_STEP,
  );
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  const [preferredPanelHeight, setPanelHeight] = usePersistentWorkbenchSize('jobLogHeight', clampHeight(
    normalizePositiveSize(initialHeight, DEFAULT_PANEL_HEIGHT),
    minHeight,
    maxHeight,
  ));
  const [renderedMaxHeight, setRenderedMaxHeight] = useState(maxHeight);
  const panelHeight = clampHeight(preferredPanelHeight, minHeight, renderedMaxHeight);
  const [isResizing, setIsResizing] = useState(false);
  const isOpen = open ?? uncontrolledOpen;

  useEffect(() => {
    const host = panelRef.current?.parentElement;
    if (!host) {
      setRenderedMaxHeight(maxHeight);
      return undefined;
    }

    const reconcileMaxHeight = () => {
      const hostHeight = host.getBoundingClientRect().height;
      const availableHeight = Math.max(
        minHeight,
        Math.floor(hostHeight - MIN_REMAINING_WORKSPACE_HEIGHT),
      );
      setRenderedMaxHeight(Math.min(maxHeight, availableHeight));
    };

    reconcileMaxHeight();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', reconcileMaxHeight);
      return () => window.removeEventListener('resize', reconcileMaxHeight);
    }

    const observer = new ResizeObserver(reconcileMaxHeight);
    observer.observe(host);
    return () => observer.disconnect();
  }, [maxHeight, minHeight]);

  useEffect(() => {
    if (isOpen) return;

    resizeDragRef.current = null;
    setIsResizing(false);
  }, [isOpen]);

  const updatePanelHeight = useCallback((nextHeight: number) => {
    setPanelHeight(clampHeight(nextHeight, minHeight, renderedMaxHeight));
  }, [minHeight, renderedMaxHeight, setPanelHeight]);

  const ensurePanelOpen = useCallback(() => {
    if (isOpen) return;
    if (open === undefined) setUncontrolledOpen(true);
    onOpenChange?.(true);
  }, [isOpen, onOpenChange, open]);

  const handleOpenToggle = useCallback(() => {
    const nextIsOpen = !isOpen;

    if (open === undefined) setUncontrolledOpen(nextIsOpen);
    onOpenChange?.(nextIsOpen);
  }, [isOpen, onOpenChange, open]);

  const handleResizePointerDown = useCallback((event: PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    ensurePanelOpen();
    event.currentTarget.focus();
    event.currentTarget.setPointerCapture(event.pointerId);
    resizeDragRef.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startHeight: panelRef.current?.getBoundingClientRect().height || panelHeight,
    };
    setIsResizing(true);
  }, [ensurePanelOpen, panelHeight]);

  const handleResizePointerMove = useCallback((event: PointerEvent<HTMLDivElement>) => {
    const dragState = resizeDragRef.current;
    if (!dragState || dragState.pointerId !== event.pointerId) return;

    event.preventDefault();
    updatePanelHeight(dragState.startHeight - (event.clientY - dragState.startY));
  }, [updatePanelHeight]);

  const finishPointerResize = useCallback((event: PointerEvent<HTMLDivElement>) => {
    const dragState = resizeDragRef.current;
    if (!dragState || dragState.pointerId !== event.pointerId) return;

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    resizeDragRef.current = null;
    setIsResizing(false);
  }, []);

  const handleResizeKeyDown = useCallback((event: KeyboardEvent<HTMLDivElement>) => {
    let nextHeight: number | null = null;
    const resizeStep = event.shiftKey ? keyboardResizeStep * 4 : keyboardResizeStep;

    switch (event.key) {
      case 'ArrowUp':
        nextHeight = panelHeight + resizeStep;
        break;
      case 'ArrowDown':
        nextHeight = panelHeight - resizeStep;
        break;
      case 'Home':
        nextHeight = minHeight;
        break;
      case 'End':
        nextHeight = renderedMaxHeight;
        break;
      default:
        return;
    }

    event.preventDefault();
    ensurePanelOpen();
    updatePanelHeight(nextHeight);
  }, [ensurePanelOpen, keyboardResizeStep, minHeight, panelHeight, renderedMaxHeight, updatePanelHeight]);

  const panelStyle: BottomPanelStyle = {
    '--workbench-bottom-panel-height': `${panelHeight}px`,
  };

  return (
    <section
      ref={panelRef}
      className={cn(styles.panel, className)}
      style={panelStyle}
      data-open={isOpen ? 'true' : 'false'}
      data-resizing={isResizing ? 'true' : 'false'}
    >
      <div
        className={styles.resizeHandle}
        data-pfm-job-log-height-resize="true"
        role="separator"
        aria-label={resizeAriaLabel}
        aria-orientation="horizontal"
        aria-valuemin={minHeight}
        aria-valuemax={renderedMaxHeight}
        aria-valuenow={panelHeight}
        aria-valuetext={`${panelHeight}px`}
        aria-controls={contentId}
        tabIndex={0}
        onKeyDown={handleResizeKeyDown}
        onPointerDown={handleResizePointerDown}
        onPointerMove={handleResizePointerMove}
        onPointerUp={finishPointerResize}
        onPointerCancel={finishPointerResize}
        onLostPointerCapture={finishPointerResize}
      >
        <GripHorizontal className={styles.resizeGrip} aria-hidden="true" />
      </div>

      <header className={styles.header}>
        <button
          id={triggerId}
          type="button"
          className={styles.tabTrigger}
          aria-expanded={isOpen}
          aria-controls={contentId}
          onClick={handleOpenToggle}
        >
          <span className={styles.tabTitle}>{title}</span>
          {isOpen ? (
            <ChevronDown className={styles.disclosureIcon} aria-hidden="true" />
          ) : (
            <ChevronUp className={styles.disclosureIcon} aria-hidden="true" />
          )}
        </button>

        {headerActions && (
          <div className={styles.headerActions}>{headerActions}</div>
        )}
      </header>

      <div
        id={contentId}
        className={cn(styles.content, contentClassName)}
        role="region"
        aria-labelledby={triggerId}
        hidden={!isOpen}
      >
        {children}
      </div>
    </section>
  );
}
