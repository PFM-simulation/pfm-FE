'use client';

import type { ReactNode } from 'react';
import { Bot, FolderSearch, ScanSearch, ServerCog } from 'lucide-react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { WorkbenchTab } from './types';
import styles from './WorkbenchTabs.module.css';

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
      className={styles.tabsRoot}
    >
      <div className={styles.navigation}>
        <TabsList
          className={styles.tabList}
          data-tab-count={showNodeMonitoringTab ? '4' : '3'}
          aria-label={t('simulation2.title')}
        >
          <TabsTrigger
            value="chat"
            className={styles.tabTrigger}
            aria-label={t('simulation2.tabs.chat')}
            title={t('simulation2.tabs.chat')}
          >
            <Bot className={styles.tabIcon} />
            <span className={styles.tabLabel}>{t('simulation2.tabs.chat')}</span>
          </TabsTrigger>
          <TabsTrigger
            value="visualization"
            className={styles.tabTrigger}
            aria-label={t('simulation2.tabs.visualization')}
            title={t('simulation2.tabs.visualization')}
          >
            <ScanSearch className={styles.tabIcon} />
            <span className={styles.tabLabel}>{t('simulation2.tabs.visualization')}</span>
          </TabsTrigger>
          <TabsTrigger
            value="resultExplorer"
            className={styles.tabTrigger}
            aria-label={t('simulation2.tabs.resultExplorer')}
            title={t('simulation2.tabs.resultExplorer')}
          >
            <FolderSearch className={styles.tabIcon} />
            <span className={styles.tabLabel}>{t('simulation2.tabs.resultExplorer')}</span>
          </TabsTrigger>
          {showNodeMonitoringTab && (
            <TabsTrigger
              value="nodeMonitoring"
              className={styles.tabTrigger}
              aria-label={t('simulation2.tabs.nodes')}
              title={t('simulation2.tabs.nodes')}
            >
              <ServerCog className={styles.tabIcon} />
              <span className={styles.tabLabel}>{t('simulation2.tabs.nodes')}</span>
            </TabsTrigger>
          )}
        </TabsList>
      </div>

      <div className={styles.tabContentFrame}>
        <TabsContent value="chat" className={styles.tabContent}>
          {chatView}
        </TabsContent>
        <TabsContent value="visualization" className={styles.tabContent}>
          {visualizationView}
        </TabsContent>
        <TabsContent value="resultExplorer" className={styles.tabContent}>
          {resultExplorerView}
        </TabsContent>
        {showNodeMonitoringTab && (
          <TabsContent value="nodeMonitoring" className={styles.tabContent}>
            {nodeMonitoringView}
          </TabsContent>
        )}
      </div>
    </Tabs>
  );
}
