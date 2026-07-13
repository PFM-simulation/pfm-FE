'use client';

import type { ReactNode } from 'react';
import { Bot, FolderSearch, ScanSearch, ServerCog } from 'lucide-react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { WorkbenchTab } from './types';

interface WorkbenchTabsProps {
  activeTab: WorkbenchTab;
  onTabChange: (tab: WorkbenchTab) => void;
  chatView: ReactNode;
  visualizationView: ReactNode;
  resultExplorerView: ReactNode;
  nodeMonitoringView?: ReactNode;
  showNodeMonitoringTab?: boolean;
}

export function WorkbenchTabs({
  activeTab,
  onTabChange,
  chatView,
  visualizationView,
  resultExplorerView,
  nodeMonitoringView = null,
  showNodeMonitoringTab = false,
}: WorkbenchTabsProps) {
  const { t } = useOptionalLanguage();

  return (
    <Tabs
      value={activeTab}
      onValueChange={value => onTabChange(value as WorkbenchTab)}
      className="flex h-full min-h-0 flex-col"
    >
      <div className="border-b border-slate-200 bg-white px-2 pt-1.5 pb-1.5">
        <TabsList className={`grid h-9 w-full bg-slate-100 ${showNodeMonitoringTab ? 'max-w-2xl grid-cols-4' : 'max-w-xl grid-cols-3'}`}>
          <TabsTrigger value="chat" className="gap-1.5 text-xs">
            <Bot className="h-3.5 w-3.5" />
            {t('simulation2.tabs.chat')}
          </TabsTrigger>
          <TabsTrigger value="visualization" className="gap-1.5 text-xs">
            <ScanSearch className="h-3.5 w-3.5" />
            {t('simulation2.tabs.visualization')}
          </TabsTrigger>
          <TabsTrigger value="resultExplorer" className="gap-1.5 text-xs">
            <FolderSearch className="h-3.5 w-3.5" />
            {t('simulation2.tabs.resultExplorer')}
          </TabsTrigger>
          {showNodeMonitoringTab && (
            <TabsTrigger value="nodeMonitoring" className="gap-1.5 text-xs">
              <ServerCog className="h-3.5 w-3.5" />
              {t('simulation2.tabs.nodes')}
            </TabsTrigger>
          )}
        </TabsList>
      </div>

      <div className="min-h-0 flex-1 overflow-hidden">
        <TabsContent value="chat" className="m-0 h-full min-h-0">
          {chatView}
        </TabsContent>
        <TabsContent value="visualization" className="m-0 h-full min-h-0">
          {visualizationView}
        </TabsContent>
        <TabsContent value="resultExplorer" className="m-0 h-full min-h-0">
          {resultExplorerView}
        </TabsContent>
        {showNodeMonitoringTab && (
          <TabsContent value="nodeMonitoring" className="m-0 h-full min-h-0">
            {nodeMonitoringView}
          </TabsContent>
        )}
      </div>
    </Tabs>
  );
}
