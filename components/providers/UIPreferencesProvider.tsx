'use client';

import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { MotionConfig } from 'framer-motion';
import { WorkbenchSettingsContext, useWorkbenchSettingsState } from '@/components/simulation/workbench/useWorkbenchSettings';
import { createUITokens, getEffectiveUIScale, type UIViewport } from '@/components/simulation/workbench/preferences/uiScale';
import { GlobalUITooltip } from '@/components/ui/GlobalUITooltip';

const INITIAL_VIEWPORT: UIViewport = {
  width: 1440, height: 900, availableWidth: 1440, availableHeight: 900, devicePixelRatio: 1, coarsePointer: false,
};

/** One application-wide settings owner; only DOM chrome tokens are changed here. */
export function UIPreferencesProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const controller = useWorkbenchSettingsState();
  const { setUIPreference } = controller;
  const preferences = controller.settings.uiPreferences;
  const [viewport, setViewport] = useState(INITIAL_VIEWPORT);
  const [systemDark, setSystemDark] = useState(false);
  const effectiveScale = getEffectiveUIScale(preferences, viewport);

  // Apply before paint so leaving the IDE never carries its dark theme onto public pages.
  useLayoutEffect(() => {
    const root = document.documentElement;
    const dark = pathname === '/simulation2' && controller.isReady
      && (preferences.theme === 'dark' || (preferences.theme === 'system' && systemDark));
    root.classList.toggle('dark', dark);
    root.style.colorScheme = dark ? 'dark' : 'light';
  }, [pathname, controller.isReady, preferences.theme, systemDark]);

  useEffect(() => {
    let frame = 0;
    const darkQuery = window.matchMedia?.('(prefers-color-scheme: dark)');
    const coarseQuery = window.matchMedia?.('(pointer: coarse)');
    const updateEnvironment = () => {
      setViewport({
        width: window.innerWidth, height: window.innerHeight,
        availableWidth: window.visualViewport?.width ?? window.innerWidth,
        availableHeight: window.visualViewport?.height ?? window.innerHeight,
        devicePixelRatio: window.devicePixelRatio || 1, coarsePointer: coarseQuery?.matches ?? false,
      });
      setSystemDark(darkQuery?.matches ?? false);
    };
    const scheduleUpdate = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(updateEnvironment);
    };
    updateEnvironment();
    window.addEventListener('resize', scheduleUpdate);
    window.visualViewport?.addEventListener('resize', scheduleUpdate);
    darkQuery?.addEventListener('change', scheduleUpdate);
    coarseQuery?.addEventListener('change', scheduleUpdate);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', scheduleUpdate);
      window.visualViewport?.removeEventListener('resize', scheduleUpdate);
      darkQuery?.removeEventListener('change', scheduleUpdate);
      coarseQuery?.removeEventListener('change', scheduleUpdate);
    };
  }, []);

  useEffect(() => {
    if (!controller.isReady) return;
    const root = document.documentElement;
    root.dataset.uiPreferences = 'true';
    root.dataset.uiAccent = preferences.accent;
    root.dataset.uiMotion = preferences.motion;
    root.dataset.uiTooltips = String(preferences.tooltipsEnabled);
    root.style.setProperty('--ui-tooltip-delay', `${preferences.tooltipDelay}ms`);
    root.dataset.uiContrast = String(preferences.highContrast);
    root.dataset.uiFocus = String(preferences.enhancedFocus);
    root.dataset.uiLabels = String(preferences.forceLabels || preferences.sidebarLabels);
    root.dataset.uiForceLabels = String(preferences.forceLabels);
    root.dataset.uiHeaderCompact = String(preferences.headerCompact);
    root.dataset.uiBounds = String(preferences.layoutBounds);
    const previousScale = root.style.getPropertyValue('--ui-scale');
    const tokens = createUITokens(preferences, viewport);
    Object.entries(tokens).forEach(([name, value]) => root.style.setProperty(name, value));
    // Layout hooks use the same resolved scale without duplicating viewport calculations.
    if (previousScale !== tokens['--ui-scale']) window.dispatchEvent(new Event('pfm-ui-tokens-changed'));
  }, [controller.isReady, preferences, viewport]);

  useEffect(() => {
    if (!preferences.ctrlWheelZoom) return;
    let nextScale = effectiveScale;
    const handleWheel = (event: WheelEvent) => {
      // Keep browser/page zoom and scientific canvas interactions intact outside UI chrome.
      if (!event.ctrlKey || !(event.target instanceof Element)
        || !event.target.closest('[data-pfm-workbench], [data-ui-preferences-surface]')
        || !event.target.closest('button, [role="toolbar"], [role="tablist"], [data-ui-preferences-surface]')
        || event.target.closest('canvas, [data-vtk-field-state], input, textarea')) return;
      event.preventDefault();
      nextScale = Math.min(1.5, Math.max(0.8, Math.round((nextScale + (event.deltaY < 0 ? 0.05 : -0.05)) * 100) / 100));
      setUIPreference('scale', nextScale);
    };
    window.addEventListener('wheel', handleWheel, { passive: false });
    return () => window.removeEventListener('wheel', handleWheel);
  }, [setUIPreference, effectiveScale, preferences.ctrlWheelZoom]);

  return (
    <WorkbenchSettingsContext.Provider value={controller}>
      <MotionConfig reducedMotion={preferences.motion === 'normal' ? 'user' : 'always'}>
        {children}
        <GlobalUITooltip enabled={preferences.tooltipsEnabled} delay={preferences.tooltipDelay} />
        {preferences.developerInfo && (
          <output className="ui-debug-info" aria-label="UI debug information">
            {viewport.width} × {viewport.height} · DPR {viewport.devicePixelRatio} · UI {Math.round(effectiveScale * 100)}% · {preferences.density}
          </output>
        )}
      </MotionConfig>
    </WorkbenchSettingsContext.Provider>
  );
}
