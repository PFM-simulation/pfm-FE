'use client';

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { HelpCircle } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { useOptionalUIPreferences } from '@/components/simulation/workbench/useWorkbenchSettings';

export interface VtkToolHelpPreviewContent {
  title: string;
  description: string;
  steps: string[];
  note?: string;
}

interface VtkToolHelpPreviewProps {
  content: VtkToolHelpPreviewContent;
  helpLabel: string;
}

interface ToolHelpPreviewPosition {
  left: number;
  maxHeight: number;
  placement: 'above' | 'below';
  top: number;
  width: number;
}

const PREVIEW_GAP_PX = 8;
const VIEWPORT_GUTTER_PX = 16;
const PREVIEW_MAX_WIDTH_PX = 360;
const PREVIEW_MAX_HEIGHT_PX = 420;
const PREVIEW_CLOSE_DELAY_MS = 120;

/** Shows analysis guidance as a non-modal hover and keyboard-focus preview. */
export function VtkToolHelpPreview({ content, helpLabel }: VtkToolHelpPreviewProps) {
  const preferences = useOptionalUIPreferences();
  const previewId = useId();
  const openTimeoutRef = useRef<number | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const closeTimeoutRef = useRef<number | null>(null);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [previewPosition, setPreviewPosition] = useState<ToolHelpPreviewPosition | null>(null);

  const clearScheduledClose = useCallback(() => {
    if (closeTimeoutRef.current === null) return;
    window.clearTimeout(closeTimeoutRef.current);
    closeTimeoutRef.current = null;
  }, []);

  const openPreview = useCallback(() => {
    clearScheduledClose();
    if (!preferences.tooltipsEnabled || isPreviewOpen || openTimeoutRef.current !== null) return;
    openTimeoutRef.current = window.setTimeout(() => {
      openTimeoutRef.current = null;
      setIsPreviewOpen(true);
    }, preferences.tooltipDelay);
  }, [clearScheduledClose, isPreviewOpen, preferences.tooltipDelay, preferences.tooltipsEnabled]);

  const closePreview = useCallback(() => {
    clearScheduledClose();
    if (openTimeoutRef.current !== null) window.clearTimeout(openTimeoutRef.current);
    openTimeoutRef.current = null;
    setIsPreviewOpen(false);
    setPreviewPosition(null);
  }, [clearScheduledClose]);

  const schedulePreviewClose = useCallback(() => {
    clearScheduledClose();
    closeTimeoutRef.current = window.setTimeout(closePreview, PREVIEW_CLOSE_DELAY_MS);
  }, [clearScheduledClose, closePreview]);

  useEffect(() => {
    if (!preferences.tooltipsEnabled) closePreview();
  }, [closePreview, preferences.tooltipsEnabled]);

  const updatePreviewPosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;

    const triggerBounds = trigger.getBoundingClientRect();
    const viewportWidth = document.documentElement.clientWidth;
    const viewportHeight = document.documentElement.clientHeight;
    const width = Math.min(
      PREVIEW_MAX_WIDTH_PX,
      Math.max(0, viewportWidth - (VIEWPORT_GUTTER_PX * 2)),
    );
    const left = Math.min(
      Math.max(VIEWPORT_GUTTER_PX, triggerBounds.right - width),
      Math.max(VIEWPORT_GUTTER_PX, viewportWidth - VIEWPORT_GUTTER_PX - width),
    );
    const availableBelow = viewportHeight - triggerBounds.bottom
      - PREVIEW_GAP_PX
      - VIEWPORT_GUTTER_PX;
    const availableAbove = triggerBounds.top - PREVIEW_GAP_PX - VIEWPORT_GUTTER_PX;
    const placement = availableBelow >= Math.min(180, availableAbove)
      ? 'below'
      : 'above';
    const availableHeight = placement === 'below' ? availableBelow : availableAbove;

    setPreviewPosition({
      left,
      maxHeight: Math.max(80, Math.min(PREVIEW_MAX_HEIGHT_PX, availableHeight)),
      placement,
      top: placement === 'below'
        ? triggerBounds.bottom + PREVIEW_GAP_PX
        : triggerBounds.top - PREVIEW_GAP_PX,
      width,
    });
  }, []);

  useLayoutEffect(() => {
    if (!isPreviewOpen) return;
    updatePreviewPosition();
  }, [content, isPreviewOpen, updatePreviewPosition]);

  useEffect(() => {
    if (!isPreviewOpen) return undefined;

    window.addEventListener('resize', updatePreviewPosition);
    window.addEventListener('scroll', updatePreviewPosition, true);
    document.addEventListener('fullscreenchange', updatePreviewPosition);
    return () => {
      window.removeEventListener('resize', updatePreviewPosition);
      window.removeEventListener('scroll', updatePreviewPosition, true);
      document.removeEventListener('fullscreenchange', updatePreviewPosition);
    };
  }, [isPreviewOpen, updatePreviewPosition]);

  useEffect(() => () => {
    clearScheduledClose();
    if (openTimeoutRef.current !== null) window.clearTimeout(openTimeoutRef.current);
    openTimeoutRef.current = null;
  }, [clearScheduledClose, preferences.tooltipsEnabled, preferences.tooltipDelay]);

  const portalHost = typeof document === 'undefined'
    ? null
    : document.fullscreenElement ?? document.body;

  return (
    <div
      className="shrink-0"
      onMouseEnter={openPreview}
      onMouseLeave={schedulePreviewClose}
    >
      <Button
        ref={triggerRef}
        type="button"
        variant="ghost"
        size="icon"
        className="h-8 w-8 rounded-[var(--pfm-radius-control,8px)] text-[var(--pfm-text-muted,#5d6b7c)] hover:bg-[var(--pfm-primary-soft,#e7f1fb)] hover:text-primary focus-visible:bg-[var(--pfm-primary-soft,#e7f1fb)] focus-visible:text-primary [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
        aria-label={helpLabel}
        aria-describedby={previewId}
        onFocus={openPreview}
        onClick={() => { if (isPreviewOpen) closePreview(); else openPreview(); }}
        onBlur={schedulePreviewClose}
        onKeyDown={event => {
          if (event.key !== 'Escape') return;
          closePreview();
          event.currentTarget.blur();
        }}
      >
        <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
      </Button>

      {preferences.tooltipsEnabled && isPreviewOpen && previewPosition && portalHost
        ? createPortal(
          <div
            id={previewId}
            role="tooltip"
            className="fixed z-[100] overflow-y-auto rounded-md border border-[var(--pfm-border-strong,#cbd5e1)] bg-[var(--pfm-surface,#fff)] p-3 text-left text-[var(--pfm-text,#334155)] opacity-100 shadow-xl transition-opacity duration-150 motion-reduce:transition-none"
            style={{
              position: 'fixed',
              zIndex: 100,
              overflowY: 'auto',
              overflowWrap: 'anywhere',
              boxSizing: 'border-box',
              left: previewPosition.left,
              maxHeight: previewPosition.maxHeight,
              top: previewPosition.top,
              transform: previewPosition.placement === 'above' ? 'translateY(-100%)' : undefined,
              width: previewPosition.width,
            }}
            onMouseEnter={clearScheduledClose}
            onMouseLeave={schedulePreviewClose}
          >
            <div className="border-b border-[var(--pfm-border,#e2e8f0)] pb-2">
              <h4 className="text-sm font-semibold text-[var(--pfm-text,#0f172a)]">{content.title}</h4>
              <p className="mt-1 text-xs leading-5 text-[var(--pfm-text-muted,#475569)]">{content.description}</p>
            </div>
            <ol className="mt-2.5 list-decimal space-y-1.5 pl-4 text-xs leading-5">
              {content.steps.map(step => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            {content.note ? (
              <p className="mt-2.5 rounded-md border border-[var(--pfm-border,#e2e8f0)] bg-[var(--pfm-surface-subtle,#f8fafc)] px-2.5 py-2 text-[0.6875rem] leading-5 text-[var(--pfm-text-muted,#475569)]">
                {content.note}
              </p>
            ) : null}
          </div>,
          portalHost,
        )
        : null}
    </div>
  );
}
