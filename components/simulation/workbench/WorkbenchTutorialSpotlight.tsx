'use client';

import { useCallback, useLayoutEffect, useState, type RefCallback } from 'react';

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
  viewportRef: RefCallback<HTMLDivElement>;
  rect: TutorialSpotlightRect | null;
  guideHorizontalClassName: string;
  guideVerticalClassName: string;
  guideMaxHeight: number | undefined;
}

const SPOTLIGHT_PADDING = 6;
const VIEWPORT_PADDING = 8;
const TARGET_SETTLE_FRAME_COUNT = 36;

const TUTORIAL_TARGET_SELECTORS: Record<TutorialTarget, string> = {
  workspace: '[data-pfm-sidebar-toggle="navigation"]',
  session: '[data-tutorial-target="session"]',
  workspaceClose: '[data-pfm-sidebar-toggle="drawer"]',
  llm: '[data-workbench-chat-send="true"]',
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
  const [viewportElement, setViewportElement] = useState<HTMLDivElement | null>(null);
  const [rect, setRect] = useState<TutorialSpotlightRect | null>(null);
  const viewportRef = useCallback((element: HTMLDivElement | null) => {
    setViewportElement(element);
  }, []);

  const measureTarget = useCallback(() => {
    const viewport = viewportElement;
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

    const nextRect = {
      left,
      top,
      width: right - left,
      height: bottom - top,
      viewportWidth,
      viewportHeight,
    };

    setRect(currentRect => (
      currentRect
      && currentRect.left === nextRect.left
      && currentRect.top === nextRect.top
      && currentRect.width === nextRect.width
      && currentRect.height === nextRect.height
      && currentRect.viewportWidth === nextRect.viewportWidth
      && currentRect.viewportHeight === nextRect.viewportHeight
        ? currentRect
        : nextRect
    ));
  }, [target, viewportElement]);

  useLayoutEffect(() => {
    const viewport = viewportElement;
    if (!viewport || !target) {
      setRect(null);
      return undefined;
    }

    let frameId: number | null = null;
    let remainingSettleFrames = 0;
    let observedTarget: HTMLElement | null = null;

    const resizeObserver = new ResizeObserver(() => {
      scheduleMeasurements(2);
    });

    const measureCurrentTarget = () => {
      const targetElement = findTutorialTarget(viewport, target);
      if (targetElement !== observedTarget) {
        if (observedTarget) resizeObserver.unobserve(observedTarget);
        observedTarget = targetElement;
        if (targetElement) {
          resizeObserver.observe(targetElement);
          targetElement.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        }
      }
      measureTarget();
    };

    const runMeasurementFrame = () => {
      frameId = null;
      measureCurrentTarget();
      remainingSettleFrames -= 1;
      if (remainingSettleFrames > 0) {
        frameId = window.requestAnimationFrame(runMeasurementFrame);
      }
    };

    function scheduleMeasurements(frameCount = TARGET_SETTLE_FRAME_COUNT) {
      remainingSettleFrames = Math.max(remainingSettleFrames, frameCount);
      if (frameId === null) frameId = window.requestAnimationFrame(runMeasurementFrame);
    }

    const mutationObserver = new MutationObserver(() => scheduleMeasurements());
    const handleLayoutMotion = () => scheduleMeasurements();

    resizeObserver.observe(viewport);
    mutationObserver.observe(viewport, {
      attributes: true,
      attributeFilter: ['aria-expanded', 'class', 'data-layout-ready', 'data-open', 'data-state', 'hidden'],
      childList: true,
      subtree: true,
    });
    viewport.addEventListener('scroll', handleLayoutMotion, true);
    viewport.addEventListener('transitionrun', handleLayoutMotion, true);
    viewport.addEventListener('transitionend', handleLayoutMotion, true);
    window.addEventListener('resize', handleLayoutMotion);
    scheduleMeasurements();

    return () => {
      if (frameId !== null) window.cancelAnimationFrame(frameId);
      resizeObserver.disconnect();
      mutationObserver.disconnect();
      viewport.removeEventListener('scroll', handleLayoutMotion, true);
      viewport.removeEventListener('transitionrun', handleLayoutMotion, true);
      viewport.removeEventListener('transitionend', handleLayoutMotion, true);
      window.removeEventListener('resize', handleLayoutMotion);
    };
  }, [measureTarget, target, viewportElement]);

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
    // Keep guidance scrollable in the space opposite the target, never over its hit area.
    guideMaxHeight: rect ? Math.max(0, targetCenterY > rect.viewportHeight / 2
      ? rect.top - 32
      : rect.viewportHeight - rect.top - rect.height - 48) : undefined,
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
