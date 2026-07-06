'use client';

import type { ReactNode } from 'react';

import type { WorkbenchTab } from './types';

interface ContextPanelProps {
  activeTab: WorkbenchTab;
  chatPanel: ReactNode;
  visualizationPanel: ReactNode;
  resultPanel: ReactNode;
  nodeMonitoringPanel?: ReactNode;
}

export function ContextPanel({
  activeTab,
  chatPanel,
  visualizationPanel,
  resultPanel,
  nodeMonitoringPanel = null,
}: ContextPanelProps) {
  if (activeTab === 'visualization') {
    return <>{visualizationPanel}</>;
  }

  if (activeTab === 'resultExplorer') {
    return <>{resultPanel}</>;
  }

  if (activeTab === 'nodeMonitoring') {
    return <>{nodeMonitoringPanel}</>;
  }

  return <>{chatPanel}</>;
}
