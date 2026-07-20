'use client';

import type { ReactNode } from 'react';
import { useEffect, useRef } from 'react';

import type { WorkbenchResultMode, WorkbenchTab } from './types';

interface ContextPanelProps {
  activeTab: WorkbenchTab;
  resultMode: WorkbenchResultMode;
  chatPanel: ReactNode;
  visualizationPanel: ReactNode;
  resultPanel: ReactNode;
  nodeMonitoringPanel?: ReactNode;
}

export function ContextPanel({
  activeTab,
  resultMode,
  chatPanel,
  visualizationPanel,
  resultPanel,
  nodeMonitoringPanel = null,
}: ContextPanelProps) {
  const activePanel = activeTab === 'results'
    ? resultMode
    : activeTab === 'nodeMonitoring'
      ? 'nodeMonitoring'
      : 'chat';
  const visitedPanelsRef = useRef(new Set([activePanel]));
  const rootRef = useRef<HTMLDivElement | null>(null);
  const panelRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const previousActivePanelRef = useRef(activePanel);
  visitedPanelsRef.current.add(activePanel);

  useEffect(() => {
    if (previousActivePanelRef.current === activePanel) return;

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
      (nextFocusTarget ?? activePanelElement)?.focus();
    }

    previousActivePanelRef.current = activePanel;
  }, [activePanel]);

  return (
    <div ref={rootRef} className="h-full min-h-0">
      {visitedPanelsRef.current.has('chat') && (
        <div ref={element => { panelRefs.current.chat = element; }} hidden={activePanel !== 'chat'} className="h-full min-h-0" tabIndex={-1}>
          {chatPanel}
        </div>
      )}
      {visitedPanelsRef.current.has('visualization') && (
        <div ref={element => { panelRefs.current.visualization = element; }} hidden={activePanel !== 'visualization'} className="h-full min-h-0" tabIndex={-1}>
          {visualizationPanel}
        </div>
      )}
      {visitedPanelsRef.current.has('explorer') && (
        <div ref={element => { panelRefs.current.explorer = element; }} hidden={activePanel !== 'explorer'} className="h-full min-h-0" tabIndex={-1}>
          {resultPanel}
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
