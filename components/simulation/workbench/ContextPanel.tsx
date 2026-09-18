'use client';

import type { ReactNode } from 'react';
import { createContext, useContext, useEffect, useRef } from 'react';

import type { WorkbenchTab } from './types';

/** Distinguishes a mounted panel from a currently visible one. */
export const ContextPanelActive = createContext(true);

interface ContextPanelProps {
  activeTab: WorkbenchTab;
  visualizationPanel: ReactNode;
  nodeMonitoringPanel: ReactNode;
}

export function ContextPanel({
  activeTab,
  visualizationPanel,
  nodeMonitoringPanel,
}: ContextPanelProps) {
  const isPanelOpen = useContext(ContextPanelActive);
  const activePanel = activeTab === 'results'
    ? 'visualization'
    : activeTab === 'nodeMonitoring'
      ? 'nodeMonitoring'
      : null;
  const visitedPanelsRef = useRef(new Set(activePanel ? [activePanel] : []));
  const rootRef = useRef<HTMLDivElement | null>(null);
  const panelRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const previousActivePanelRef = useRef(activePanel);
  if (activePanel) visitedPanelsRef.current.add(activePanel);

  useEffect(() => {
    if (previousActivePanelRef.current === activePanel) return;
    if (!activePanel) {
      previousActivePanelRef.current = activePanel;
      return;
    }

    const activeElement = document.activeElement;
    if (
      activeElement instanceof HTMLElement
      && rootRef.current?.contains(activeElement)
      && activeElement.closest('[hidden]')
    ) {
      const activePanelElement = panelRefs.current[activePanel];
      const nextFocusTarget = activePanelElement?.querySelector<HTMLElement>([
        'button:not([disabled])',
        'a[href]',
        'input:not([disabled])',
        'select:not([disabled])',
        'textarea:not([disabled])',
        '[tabindex]:not([tabindex="-1"])',
      ].join(','));
      (nextFocusTarget ?? activePanelElement)?.focus({ preventScroll: true });
    }

    previousActivePanelRef.current = activePanel;
  }, [activePanel]);

  return (
    <div ref={rootRef} className="h-full min-h-0">
      {visitedPanelsRef.current.has('visualization') && (
        <div ref={element => { panelRefs.current.visualization = element; }} hidden={activePanel !== 'visualization'} className="h-full min-h-0" tabIndex={-1}>
          <ContextPanelActive.Provider value={isPanelOpen && activePanel === 'visualization'}>
            {visualizationPanel}
          </ContextPanelActive.Provider>
        </div>
      )}
      {visitedPanelsRef.current.has('nodeMonitoring') && (
        <div ref={element => { panelRefs.current.nodeMonitoring = element; }} hidden={activePanel !== 'nodeMonitoring'} className="h-full min-h-0" tabIndex={-1}>
          {nodeMonitoringPanel}
        </div>
      )}
    </div>
  );
}
