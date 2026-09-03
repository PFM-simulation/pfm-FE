'use client';

import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from 'react';

import type { TutorialTarget } from './workbenchTutorialSteps';
import styles from './WorkbenchTutorialDialog.module.css';

export interface TutorialSpotlightRect {
  left: number;
  top: number;
  width: number;
  height: number;
  viewportWidth: number;
  viewportHeight: number;
}

interface TutorialSpotlightLayout {
  viewportRef: RefObject<HTMLDivElement>;
  rect: TutorialSpotlightRect | null;
  guideHorizontalClassName: string;
  guideVerticalClassName: string;
}

const SPOTLIGHT_PADDING = 6;
const VIEWPORT_PADDING = 8;

const TUTORIAL_TARGET_SELECTORS: Record<TutorialTarget, string> = {
  workspace: '[data-pfm-sidebar-toggle="navigation"]',
  session: '[data-tutorial-target="session"]',
  workspaceClose: '[data-pfm-sidebar-toggle="drawer"]',
  llm: '[data-workbench-chat-send="true"]',
  parameters: '[data-workbench-tab="parameters"]',
  parameterToggle: '[data-tutorial-target="parameterToggle"]',
  results: '[data-workbench-tab="results"]',
  run: '[data-tutorial-target="run"]',
  timeline: '[data-tutorial-target="timeline"]',
  analysis: '[data-tutorial-target="analysis"]',
};

function findTutorialTarget(viewport: HTMLDivElement, target: TutorialTarget): HTMLElement | null {
  return viewport.querySelector<HTMLElement>(TUTORIAL_TARGET_SELECTORS[target]);
}

/**
 * Measures the active mock control inside the tutorial viewport. Bounds are
 * intersected with the viewport so neither the dim layer nor focus ring can
 * escape the dialog, including after nested panel or horizontal scrolling.
 */
export function useTutorialSpotlightLayout(
  target: TutorialTarget | null,
): TutorialSpotlightLayout {
  const viewportRef = useRef<HTMLDivElement>(null);
  const [rect, setRect] = useState<TutorialSpotlightRect | null>(null);

  const measureTarget = useCallback(() => {
    const viewport = viewportRef.current;
    if (!viewport || !target) {
      setRect(null);
      return;
    }

    const targetElement = findTutorialTarget(viewport, target);
    if (!targetElement) {
      setRect(null);
      return;
    }

    const viewportBounds = viewport.getBoundingClientRect();
    const targetBounds = targetElement.getBoundingClientRect();
    const viewportWidth = viewport.clientWidth;
    const viewportHeight = viewport.clientHeight;
    const left = Math.max(
      VIEWPORT_PADDING,
      targetBounds.left - viewportBounds.left - SPOTLIGHT_PADDING,
    );
    const top = Math.max(
      VIEWPORT_PADDING,
      targetBounds.top - viewportBounds.top - SPOTLIGHT_PADDING,
    );
    const right = Math.min(
      viewportWidth - VIEWPORT_PADDING,
      targetBounds.right - viewportBounds.left + SPOTLIGHT_PADDING,
    );
    const bottom = Math.min(
      viewportHeight - VIEWPORT_PADDING,
      targetBounds.bottom - viewportBounds.top + SPOTLIGHT_PADDING,
    );

    if (right <= left || bottom <= top) {
      setRect(null);
      return;
    }

    setRect({
      left,
      top,
      width: right - left,
      height: bottom - top,
      viewportWidth,
      viewportHeight,
    });
  }, [target]);

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport || !target) {
      setRect(null);
      return undefined;
    }

    const targetElement = findTutorialTarget(viewport, target);
    if (!targetElement) {
      setRect(null);
      return undefined;
    }

    targetElement.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const frameId = window.requestAnimationFrame(measureTarget);
    const resizeObserver = new ResizeObserver(measureTarget);
    resizeObserver.observe(viewport);
    resizeObserver.observe(targetElement);
    viewport.addEventListener('scroll', measureTarget, true);
    window.addEventListener('resize', measureTarget);

    return () => {
      window.cancelAnimationFrame(frameId);
      resizeObserver.disconnect();
      viewport.removeEventListener('scroll', measureTarget, true);
      window.removeEventListener('resize', measureTarget);
    };
  }, [measureTarget, target]);

  const targetCenterX = rect ? rect.left + rect.width / 2 : 0;
  const targetCenterY = rect ? rect.top + rect.height / 2 : 0;

  return {
    viewportRef,
    rect,
    guideHorizontalClassName: rect && targetCenterX > rect.viewportWidth / 2
      ? styles.guideLeft
      : styles.guideRight,
    guideVerticalClassName: rect && targetCenterY > rect.viewportHeight / 2
      ? styles.guideTop
      : styles.guideBottom,
  };
}

export function WorkbenchTutorialSpotlight({
  rect,
}: {
  rect: TutorialSpotlightRect | null;
}) {
  if (!rect) return null;

  const right = rect.left + rect.width;
  const bottom = rect.top + rect.height;

  return (
    <div className={styles.spotlightLayer} aria-hidden="true">
      <span className={styles.spotlightScrim} style={{ inset: `0 0 ${rect.viewportHeight - rect.top}px 0` }} />
      <span
        className={styles.spotlightScrim}
        style={{ left: 0, top: rect.top, width: rect.left, height: rect.height }}
      />
      <span
        className={styles.spotlightScrim}
        style={{ left: right, right: 0, top: rect.top, height: rect.height }}
      />
      <span className={styles.spotlightScrim} style={{ inset: `${bottom}px 0 0 0` }} />
      <span
        className={styles.spotlightFrame}
        style={{ left: rect.left, top: rect.top, width: rect.width, height: rect.height }}
      />
    </div>
  );
}
