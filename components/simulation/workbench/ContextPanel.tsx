'use client';

import type { ReactNode } from 'react';

import type { WorkbenchTab } from './types';

interface ContextPanelProps {
  activeTab: WorkbenchTab;
  chatPanel: ReactNode;
  visualizationPanel: ReactNode;
  resultPanel: ReactNode;
}

export function ContextPanel({
  activeTab,
  chatPanel,
  visualizationPanel,
  resultPanel,
}: ContextPanelProps) {
  if (activeTab === 'visualization') {
    return <>{visualizationPanel}</>;
  }

  if (activeTab === 'resultExplorer') {
    return <>{resultPanel}</>;
  }

  return <>{chatPanel}</>;
}
