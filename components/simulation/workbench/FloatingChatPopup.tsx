'use client';

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { Bot, MoveDiagonal2, Trash2, X } from 'lucide-react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

import {
  getFloatingChatButtonSize,
  FLOATING_CHAT_VIEWPORT_GAP as VIEWPORT_GAP,
  useFloatingChatResize,
  type FloatingChatViewport,
} from './useFloatingChatResize';

import { useFloatingChatDrag } from './useFloatingChatDrag';
import styles from './FloatingChatPopup.module.css';

const KEYBOARD_MOVE_STEP = 16;

interface Point {
  x: number;
  y: number;
}

interface FloatingChatPopupProps {
  children: ReactNode;
  visible: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onTriggerElementChange?: (element: HTMLButtonElement | null) => void;
  reserveBottomNavigation?: boolean;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

function getDefaultPosition(viewport: FloatingChatViewport): Point {
  const BUTTON_SIZE = getFloatingChatButtonSize(viewport);
  return {
    x: viewport.left + Math.max(VIEWPORT_GAP, viewport.width - BUTTON_SIZE - VIEWPORT_GAP),
    y: viewport.top + Math.max(VIEWPORT_GAP, viewport.height - BUTTON_SIZE - VIEWPORT_GAP),
  };
}

function clampPosition(position: Point, viewport: FloatingChatViewport): Point {
  const BUTTON_SIZE = getFloatingChatButtonSize(viewport);
  return {
    x: clamp(position.x, viewport.left + VIEWPORT_GAP, viewport.left + viewport.width - BUTTON_SIZE - VIEWPORT_GAP),
    y: clamp(position.y, viewport.top + VIEWPORT_GAP, viewport.top + viewport.height - BUTTON_SIZE - VIEWPORT_GAP),
  };
}

export function FloatingChatPopup({
  children,
  visible,
  open,
  onOpenChange,
  onTriggerElementChange,
  reserveBottomNavigation = false,
}: FloatingChatPopupProps) {
  const { t } = useOptionalLanguage();
  const [viewport, setViewport] = useState<FloatingChatViewport | null>(null);
  const BUTTON_SIZE = viewport ? getFloatingChatButtonSize(viewport) : 44;
  const [position, setPosition] = useState<Point | null>(null);
  const popupId = useId();
  const resizeHintId = useId();
  const resize = useFloatingChatResize({ viewport, position, active: visible && open });
  const popupLayout = resize.layout;
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const assignButtonRef = useCallback((element: HTMLButtonElement | null) => {
    buttonRef.current = element;
    onTriggerElementChange?.(element);
  }, [onTriggerElementChange]);

  useLayoutEffect(() => {
    const syncViewport = () => {
      const nextViewport = {
        width: window.visualViewport?.width ?? window.innerWidth,
        height: window.visualViewport?.height ?? window.innerHeight,
        left: window.visualViewport?.offsetLeft ?? 0,
        top: window.visualViewport?.offsetTop ?? 0,
      };
      const navigation = reserveBottomNavigation
        ? document.querySelector<HTMLElement>('[data-workbench-bottom-navigation="true"]')
        : null;
      if (navigation) {
        nextViewport.height = Math.min(nextViewport.height, Math.max(0, navigation.getBoundingClientRect().top - nextViewport.top));
      }
      setViewport(nextViewport);
      setPosition(current => clampPosition(current ?? getDefaultPosition(nextViewport), nextViewport));
    };

    syncViewport();
    window.addEventListener('resize', syncViewport);
    window.visualViewport?.addEventListener('resize', syncViewport);
    window.visualViewport?.addEventListener('scroll', syncViewport);
    document.addEventListener('fullscreenchange', syncViewport);

    return () => {
      window.removeEventListener('resize', syncViewport);
      window.visualViewport?.removeEventListener('resize', syncViewport);
      window.visualViewport?.removeEventListener('scroll', syncViewport);
      document.removeEventListener('fullscreenchange', syncViewport);
    };
  }, [reserveBottomNavigation]);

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

  const drag = useFloatingChatDrag({
    active: visible,
    position,
    buttonSize: BUTTON_SIZE,
    moveButton,
    onDismiss: () => onOpenChange(false),
  });

  useEffect(() => {
    if (drag.isDismissed && open) onOpenChange(false);
  }, [drag.isDismissed, open, onOpenChange]);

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

  if (!visible || drag.isDismissed || !position || !viewport) return null;

  return createPortal(
    <div className="pointer-events-none fixed inset-0 z-[65]">
      {open && popupLayout && (
        <section
          id={popupId}
          className="pointer-events-auto fixed flex overflow-hidden rounded-[var(--pfm-radius-panel,12px)] border border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] shadow-[0_20px_56px_rgba(15,35,58,0.26)]"
          style={{ width: popupLayout.width, height: popupLayout.height, left: popupLayout.left, top: popupLayout.top }}
          role="dialog"
          aria-label={t('simulation2.chat.floatingTitle')}
        >
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <div className={cn(
              'flex h-11 shrink-0 items-center gap-2 border-b border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface-subtle,#f7f9fc)] px-3',
              popupLayout.growsUp && (popupLayout.growsLeft ? 'pl-12' : 'pr-12'),
            )}>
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
            <div className="min-h-0 min-w-0 flex-1 overflow-hidden">{children}</div>
            {!popupLayout.growsUp && <div className="h-8 shrink-0 [@media(pointer:coarse)]:h-11" />}
          </div>
          <button
            type="button"
            className={cn(
              'absolute z-10 flex h-8 w-8 touch-none select-none items-center justify-center rounded text-[var(--pfm-text-muted,#5d6b7c)] hover:bg-[var(--pfm-primary-soft,#e7f1fb)] hover:text-[var(--pfm-primary,#07539a)] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--pfm-primary,#07539a)] [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11',
              popupLayout.growsUp ? 'top-0' : 'bottom-0',
              popupLayout.growsLeft ? 'left-0' : 'right-0',
              popupLayout.growsLeft === popupLayout.growsUp ? 'cursor-nwse-resize' : 'cursor-nesw-resize',
            )}
            aria-label={t('simulation2.chat.floatingResize')}
            aria-describedby={resizeHintId}
            aria-controls={popupId}
            aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown"
            title={t('simulation2.chat.floatingResizeHint')}
            onPointerDown={resize.onPointerDown}
            onPointerMove={resize.onPointerMove}
            onPointerUp={resize.onPointerEnd}
            onPointerCancel={resize.onPointerEnd}
            onLostPointerCapture={resize.onPointerEnd}
            onKeyDown={resize.onKeyDown}
          >
            <MoveDiagonal2 className={cn('h-4 w-4', popupLayout.growsLeft !== popupLayout.growsUp && 'rotate-90')} aria-hidden="true" />
            <span id={resizeHintId} className="sr-only">{t('simulation2.chat.floatingResizeHint')}</span>
          </button>
        </section>
      )}

      {drag.isDragging && (
        <>
          <div
            aria-hidden="true"
            className={styles.dismissBackdrop}
            style={{ left: viewport.left, width: viewport.width, top: viewport.top + viewport.height - 176 }}
          />
          <div
            ref={drag.trashRef}
            role="status"
            aria-label={t('simulation2.chat.floatingTrash')}
            data-floating-chat-trash="true"
            data-active={drag.isOverTrash}
            className={styles.dismissTarget}
            style={{
              left: viewport.left + viewport.width / 2,
              top: `calc(${viewport.top + viewport.height - 100}px - env(safe-area-inset-bottom, 0px))`,
            }}
          >
            <span className={styles.dismissSurface}>
              <Trash2 className="h-[22px] w-[22px]" strokeWidth={1.75} aria-hidden="true" />
            </span>
          </div>
        </>
      )}
      <Button
        ref={assignButtonRef}
        data-floating-chat-trigger="true"
        data-dragging={drag.isDragging}
        data-dismiss-active={drag.isOverTrash}
        type="button"
        variant={null}
        size={null}
        className={cn(styles.draggedTrigger, 'pointer-events-auto fixed shrink-0 touch-none border-2 border-white bg-[var(--pfm-primary,#07539a)] text-white')}
        // Keep geometry aligned with drag/popup bounds despite global UI density and button styles.
        style={{
          left: position.x,
          top: position.y,
          width: BUTTON_SIZE,
          height: BUTTON_SIZE,
          minWidth: BUTTON_SIZE,
          minHeight: BUTTON_SIZE,
          maxWidth: BUTTON_SIZE,
          maxHeight: BUTTON_SIZE,
          padding: 0,
          borderRadius: '50%',
        }}
        onPointerDown={drag.onPointerDown}
        onPointerMove={drag.onPointerMove}
        onPointerUp={drag.onPointerEnd}
        onPointerCancel={drag.onPointerEnd}
        onLostPointerCapture={drag.onPointerEnd}
        onKeyDown={handleKeyDown}
        onClick={() => {
          if (drag.consumeDragClick()) return;
          onOpenChange(!open);
        }}
        aria-expanded={open}
        aria-label={open
          ? t('simulation2.chat.floatingClose')
          : t('simulation2.chat.floatingOpen')}
        aria-describedby="pfm-floating-chat-move-hint"
        title={t('simulation2.chat.floatingMoveHint')}
      >
        <Bot style={{ width: Math.round(BUTTON_SIZE * 4 / 9), height: Math.round(BUTTON_SIZE * 4 / 9) }} aria-hidden="true" />
        <span id="pfm-floating-chat-move-hint" className="sr-only">
          {t('simulation2.chat.floatingMoveHint')}
        </span>
      </Button>
    </div>,
    document.fullscreenElement ?? document.body,
  );
}
