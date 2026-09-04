'use client';

import { useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { MessageCircleMore } from 'lucide-react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import styles from './FloatingChatFirstUseSpotlight.module.css';

const TARGET_GAP = 8;
const VIEWPORT_GAP = 12;
const GUIDE_GAP = 18;
const GUIDE_MAX_WIDTH = 360;
const GUIDE_ESTIMATED_HEIGHT = 156;

interface SpotlightRect {
  top: number;
  right: number;
  bottom: number;
  left: number;
  width: number;
  height: number;
}

interface FloatingChatFirstUseSpotlightProps {
  open: boolean;
  target: HTMLElement | null;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

function measureTarget(target: HTMLElement): SpotlightRect | null {
  const bounds = target.getBoundingClientRect();
  if (bounds.width <= 0 || bounds.height <= 0) return null;

  const left = clamp(bounds.left - TARGET_GAP, 0, window.innerWidth);
  const top = clamp(bounds.top - TARGET_GAP, 0, window.innerHeight);
  const right = clamp(bounds.right + TARGET_GAP, left, window.innerWidth);
  const bottom = clamp(bounds.bottom + TARGET_GAP, top, window.innerHeight);

  return {
    top,
    right,
    bottom,
    left,
    width: right - left,
    height: bottom - top,
  };
}

export function FloatingChatFirstUseSpotlight({
  open,
  target,
}: FloatingChatFirstUseSpotlightProps) {
  const { t } = useOptionalLanguage();
  const [targetRect, setTargetRect] = useState<SpotlightRect | null>(null);

  useLayoutEffect(() => {
    if (!open || !target) {
      setTargetRect(null);
      return undefined;
    }

    let animationFrame = 0;
    const syncTarget = () => {
      window.cancelAnimationFrame(animationFrame);
      animationFrame = window.requestAnimationFrame(() => {
        setTargetRect(measureTarget(target));
      });
    };

    setTargetRect(measureTarget(target));
    const resizeObserver = new ResizeObserver(syncTarget);
    resizeObserver.observe(target);
    window.addEventListener('resize', syncTarget);
    window.visualViewport?.addEventListener('resize', syncTarget);
    document.addEventListener('scroll', syncTarget, true);
    document.addEventListener('pointermove', syncTarget, true);
    document.addEventListener('fullscreenchange', syncTarget);

    return () => {
      window.cancelAnimationFrame(animationFrame);
      resizeObserver.disconnect();
      window.removeEventListener('resize', syncTarget);
      window.visualViewport?.removeEventListener('resize', syncTarget);
      document.removeEventListener('scroll', syncTarget, true);
      document.removeEventListener('pointermove', syncTarget, true);
      document.removeEventListener('fullscreenchange', syncTarget);
    };
  }, [open, target]);

  if (!open || !targetRect || typeof document === 'undefined') return null;

  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  const guideWidth = Math.min(GUIDE_MAX_WIDTH, viewportWidth - VIEWPORT_GAP * 2);
  const availableAbove = targetRect.top - GUIDE_GAP - VIEWPORT_GAP;
  const availableBelow = viewportHeight - targetRect.bottom - GUIDE_GAP - VIEWPORT_GAP;
  const placeAbove = availableAbove >= GUIDE_ESTIMATED_HEIGHT
    || availableAbove >= availableBelow;
  const guideTop = placeAbove
    ? targetRect.top - GUIDE_ESTIMATED_HEIGHT - GUIDE_GAP
    : Math.min(
      targetRect.bottom + GUIDE_GAP,
      viewportHeight - GUIDE_ESTIMATED_HEIGHT - VIEWPORT_GAP,
    );
  const guideLeft = clamp(
    targetRect.right - guideWidth,
    VIEWPORT_GAP,
    viewportWidth - guideWidth - VIEWPORT_GAP,
  );

  return createPortal(
    <div className={styles.overlay} aria-live="polite">
      <div className={styles.scrim} style={{ inset: `0 0 auto 0`, height: targetRect.top }} />
      <div
        className={styles.scrim}
        style={{
          left: 0,
          top: targetRect.top,
          width: targetRect.left,
          height: targetRect.height,
        }}
      />
      <div
        className={styles.scrim}
        style={{
          left: targetRect.right,
          right: 0,
          top: targetRect.top,
          height: targetRect.height,
        }}
      />
      <div
        className={styles.scrim}
        style={{ inset: `${targetRect.bottom}px 0 0 0` }}
      />
      <div
        className={styles.focusFrame}
        style={{
          left: targetRect.left,
          top: targetRect.top,
          width: targetRect.width,
          height: targetRect.height,
        }}
        aria-hidden="true"
      />
      <aside
        className={styles.guide}
        style={{ left: guideLeft, top: Math.max(VIEWPORT_GAP, guideTop), width: guideWidth }}
        role="status"
      >
        <span className={styles.icon}>
          <MessageCircleMore className="h-5 w-5" aria-hidden="true" />
        </span>
        <div>
          <p className={styles.title}>{t('simulation2.chat.firstUseTitle')}</p>
          <p className={styles.body}>{t('simulation2.chat.firstUseDescription')}</p>
          <p className={styles.hint}>{t('simulation2.chat.firstUseHint')}</p>
        </div>
      </aside>
    </div>,
    document.fullscreenElement ?? document.body,
  );
}
