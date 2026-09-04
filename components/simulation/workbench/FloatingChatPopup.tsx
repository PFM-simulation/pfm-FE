'use client';

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { Bot, X } from 'lucide-react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';

const BUTTON_SIZE = 60;
const VIEWPORT_GAP = 16;
const POPUP_GAP = 12;
const KEYBOARD_MOVE_STEP = 16;

interface Point {
  x: number;
  y: number;
}

interface ViewportSize {
  width: number;
  height: number;
}

interface DragState {
  pointerId: number;
  offsetX: number;
  offsetY: number;
  startX: number;
  startY: number;
  moved: boolean;
}

interface FloatingChatPopupProps {
  children: ReactNode;
  visible: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onTriggerElementChange?: (element: HTMLButtonElement | null) => void;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

function getDefaultPosition(viewport: ViewportSize): Point {
  return {
    x: Math.max(VIEWPORT_GAP, viewport.width - BUTTON_SIZE - VIEWPORT_GAP),
    y: Math.max(VIEWPORT_GAP, viewport.height - BUTTON_SIZE - VIEWPORT_GAP),
  };
}

function clampPosition(position: Point, viewport: ViewportSize): Point {
  return {
    x: clamp(position.x, VIEWPORT_GAP, viewport.width - BUTTON_SIZE - VIEWPORT_GAP),
    y: clamp(position.y, VIEWPORT_GAP, viewport.height - BUTTON_SIZE - VIEWPORT_GAP),
  };
}

export function FloatingChatPopup({
  children,
  visible,
  open,
  onOpenChange,
  onTriggerElementChange,
}: FloatingChatPopupProps) {
  const { t } = useOptionalLanguage();
  const [viewport, setViewport] = useState<ViewportSize | null>(null);
  const [position, setPosition] = useState<Point | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const dragStateRef = useRef<DragState | null>(null);
  const suppressClickRef = useRef(false);
  const assignButtonRef = useCallback((element: HTMLButtonElement | null) => {
    buttonRef.current = element;
    onTriggerElementChange?.(element);
  }, [onTriggerElementChange]);

  useLayoutEffect(() => {
    const syncViewport = () => {
      const nextViewport = {
        width: window.innerWidth,
        height: window.innerHeight,
      };
      setViewport(nextViewport);
      setPosition(current => clampPosition(current ?? getDefaultPosition(nextViewport), nextViewport));
    };

    syncViewport();
    window.addEventListener('resize', syncViewport);
    window.visualViewport?.addEventListener('resize', syncViewport);
    document.addEventListener('fullscreenchange', syncViewport);

    return () => {
      window.removeEventListener('resize', syncViewport);
      window.visualViewport?.removeEventListener('resize', syncViewport);
      document.removeEventListener('fullscreenchange', syncViewport);
    };
  }, []);

  useEffect(() => {
    if (!visible && open) onOpenChange(false);
  }, [onOpenChange, open, visible]);

  useEffect(() => {
    if (!open) return undefined;

    closeButtonRef.current?.focus();
    const closeOnEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      onOpenChange(false);
      buttonRef.current?.focus();
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [onOpenChange, open]);

  const moveButton = useCallback((nextPosition: Point) => {
    if (!viewport) return;
    setPosition(clampPosition(nextPosition, viewport));
  }, [viewport]);

  const handlePointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (!position || event.button !== 0) return;
    dragStateRef.current = {
      pointerId: event.pointerId,
      offsetX: event.clientX - position.x,
      offsetY: event.clientY - position.y,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    const dragState = dragStateRef.current;
    if (!dragState || dragState.pointerId !== event.pointerId) return;

    if (Math.hypot(event.clientX - dragState.startX, event.clientY - dragState.startY) > 4) {
      dragState.moved = true;
    }
    moveButton({
      x: event.clientX - dragState.offsetX,
      y: event.clientY - dragState.offsetY,
    });
  };

  const finishPointerInteraction = (event: PointerEvent<HTMLButtonElement>) => {
    const dragState = dragStateRef.current;
    if (!dragState || dragState.pointerId !== event.pointerId) return;
    suppressClickRef.current = dragState.moved;
    dragStateRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (!position) return;
    const delta = event.shiftKey ? KEYBOARD_MOVE_STEP * 2 : KEYBOARD_MOVE_STEP;
    const direction = {
      ArrowLeft: { x: -delta, y: 0 },
      ArrowRight: { x: delta, y: 0 },
      ArrowUp: { x: 0, y: -delta },
      ArrowDown: { x: 0, y: delta },
    }[event.key];
    if (!direction) return;

    event.preventDefault();
    moveButton({ x: position.x + direction.x, y: position.y + direction.y });
  };

  const popupStyle = useMemo(() => {
    if (!viewport || !position) return null;
    const width = Math.min(440, viewport.width - VIEWPORT_GAP * 2);
    const availableAbove = position.y - POPUP_GAP - VIEWPORT_GAP;
    const availableBelow = viewport.height
      - position.y
      - BUTTON_SIZE
      - POPUP_GAP
      - VIEWPORT_GAP;
    const placeAbove = availableAbove >= availableBelow;
    const height = Math.min(620, Math.max(0, placeAbove ? availableAbove : availableBelow));
    const left = clamp(
      position.x + BUTTON_SIZE - width,
      VIEWPORT_GAP,
      viewport.width - width - VIEWPORT_GAP,
    );
    const top = placeAbove
      ? position.y - height - POPUP_GAP
      : position.y + BUTTON_SIZE + POPUP_GAP;
    return { width, height, left, top };
  }, [position, viewport]);

  if (!visible || !position || !viewport) return null;

  return createPortal(
    <div className="pointer-events-none fixed inset-0 z-[65]">
      {open && popupStyle && (
        <section
          className="pointer-events-auto fixed flex overflow-hidden rounded-[var(--pfm-radius-panel,12px)] border border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] shadow-[0_20px_56px_rgba(15,35,58,0.26)]"
          style={popupStyle}
          role="dialog"
          aria-label={t('simulation2.chat.floatingTitle')}
        >
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex h-11 shrink-0 items-center gap-2 border-b border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface-subtle,#f7f9fc)] px-3">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--pfm-primary-soft,#e7f1fb)] text-[var(--pfm-primary,#07539a)]">
                <Bot className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1 truncate text-sm font-semibold text-[var(--pfm-text,#132238)]">
                {t('simulation2.chat.floatingTitle')}
              </span>
              <Button
                ref={closeButtonRef}
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8 shrink-0 rounded-full text-[var(--pfm-text-muted,#5d6b7c)] hover:bg-[var(--pfm-primary-soft,#e7f1fb)] hover:text-[var(--pfm-primary,#07539a)]"
                onClick={() => {
                  onOpenChange(false);
                  buttonRef.current?.focus();
                }}
                aria-label={t('simulation2.chat.floatingClose')}
                title={t('simulation2.chat.floatingClose')}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
            <div className="min-h-0 flex-1">{children}</div>
          </div>
        </section>
      )}

      <Button
        ref={assignButtonRef}
        data-floating-chat-trigger="true"
        type="button"
        size={null}
        className="pointer-events-auto fixed h-[60px] w-[60px] touch-none rounded-full border-2 border-white bg-[var(--pfm-primary,#07539a)] p-0 text-white shadow-[0_12px_30px_rgba(7,83,154,0.34)] hover:brightness-95 focus-visible:ring-4 focus-visible:ring-[var(--pfm-primary-soft,#e7f1fb)] active:cursor-grabbing"
        style={{ left: position.x, top: position.y }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishPointerInteraction}
        onPointerCancel={finishPointerInteraction}
        onKeyDown={handleKeyDown}
        onClick={() => {
          if (suppressClickRef.current) {
            suppressClickRef.current = false;
            return;
          }
          onOpenChange(!open);
        }}
        aria-expanded={open}
        aria-label={open
          ? t('simulation2.chat.floatingClose')
          : t('simulation2.chat.floatingOpen')}
        aria-describedby="pfm-floating-chat-move-hint"
        title={t('simulation2.chat.floatingMoveHint')}
      >
        <Bot className="h-7 w-7" aria-hidden="true" />
        <span id="pfm-floating-chat-move-hint" className="sr-only">
          {t('simulation2.chat.floatingMoveHint')}
        </span>
      </Button>
    </div>,
    document.fullscreenElement ?? document.body,
  );
}
