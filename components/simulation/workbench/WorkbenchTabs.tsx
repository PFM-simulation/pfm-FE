'use client';

import type { ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import { FolderSearch, MessageSquare, ServerCog, SlidersHorizontal } from 'lucide-react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { SimulationStatus } from '@/lib/api/simulations';
import { SIMULATION_STATUS_COLOR_META } from './simulationStatusPresentation';
import type { WorkbenchTab } from './types';
import styles from './WorkbenchTabs.module.css';

interface WorkbenchTabsProps {
  activeTab: WorkbenchTab;
  isVisualizationFullscreen?: boolean;
  simulationStatus: SimulationStatus | null;
  onTabChange: (tab: WorkbenchTab) => void;
  chatView: ReactNode;
  parameterView: ReactNode;
  visualizationView: ReactNode;
  resultFooter: ReactNode;
  nodeMonitoringView?: ReactNode;
  showNodeMonitoringTab?: boolean;
  navigationLeadingAction?: ReactNode;
  navigationTrailingActions?: ReactNode;
}

export function WorkbenchTabs({
  activeTab,
  isVisualizationFullscreen = false,
  simulationStatus,
  onTabChange,
  chatView,
  parameterView,
  visualizationView,
  resultFooter,
  nodeMonitoringView = null,
  showNodeMonitoringTab = false,
  navigationLeadingAction = null,
  navigationTrailingActions = null,
}: WorkbenchTabsProps) {
  const { t } = useOptionalLanguage();
  const visitedTabsRef = useRef<Set<WorkbenchTab>>(new Set(['chat']));
  const tabContentFrameRef = useRef<HTMLDivElement | null>(null);
  const chatTriggerRef = useRef<HTMLButtonElement | null>(null);
  const parametersTriggerRef = useRef<HTMLButtonElement | null>(null);
  const resultsTriggerRef = useRef<HTMLButtonElement | null>(null);
  const nodesTriggerRef = useRef<HTMLButtonElement | null>(null);
  const previousActiveTabRef = useRef(activeTab);
  const restoreNodeMonitoringAfterCompactRef = useRef(false);
  const [tabOrientation, setTabOrientation] = useState<'horizontal' | 'vertical'>('horizontal');
  const resultsTabLabel = t('simulation2.tabs.run');
  const selectedSimulationStatusLabel = simulationStatus
    ? t(`simulation2.status.${simulationStatus}`)
    : null;
  const resultsTabAccessibleLabel = selectedSimulationStatusLabel
    ? `${resultsTabLabel}: ${selectedSimulationStatusLabel}`
    : resultsTabLabel;

  visitedTabsRef.current.add(activeTab);

  useEffect(() => {
    const activeElement = document.activeElement;
    const primaryTabChanged = previousActiveTabRef.current !== activeTab;
    const focusWasHidden = activeElement instanceof HTMLElement
      && !!activeElement.closest('[hidden], [data-state="inactive"]');
    const primaryTabTriggerHadFocus = activeElement === chatTriggerRef.current
      || activeElement === parametersTriggerRef.current
      || activeElement === resultsTriggerRef.current
      || activeElement === nodesTriggerRef.current;

    if (
      primaryTabChanged
      && focusWasHidden
      && activeElement instanceof HTMLElement
      && (
        tabContentFrameRef.current?.contains(activeElement)
        || primaryTabTriggerHadFocus
      )
    ) {
      const trigger = activeTab === 'chat'
        ? chatTriggerRef.current
        : activeTab === 'parameters'
          ? parametersTriggerRef.current
          : activeTab === 'results'
            ? resultsTriggerRef.current
            : nodesTriggerRef.current;
      trigger?.focus();
    }

    previousActiveTabRef.current = activeTab;
  }, [activeTab]);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;

    const mediaQuery = window.matchMedia('(max-width: 1279px)');
    const keepAdvancedTabsOutOfCompactNavigation = (isCompact: boolean) => {
      if (isCompact && activeTab === 'nodeMonitoring') {
        restoreNodeMonitoringAfterCompactRef.current = true;
        onTabChange('results');
        return;
      }
      if (isCompact && activeTab !== 'results') {
        restoreNodeMonitoringAfterCompactRef.current = false;
        return;
      }
      if (!isCompact && restoreNodeMonitoringAfterCompactRef.current) {
        const shouldRestoreNodeMonitoring = activeTab === 'results' && showNodeMonitoringTab;
        restoreNodeMonitoringAfterCompactRef.current = false;
        if (shouldRestoreNodeMonitoring) onTabChange('nodeMonitoring');
      }
    };
    const handleMediaChange = (event: MediaQueryListEvent) => {
      keepAdvancedTabsOutOfCompactNavigation(event.matches);
    };

    keepAdvancedTabsOutOfCompactNavigation(mediaQuery.matches);
    mediaQuery.addEventListener('change', handleMediaChange);

    return () => mediaQuery.removeEventListener('change', handleMediaChange);
  }, [activeTab, onTabChange, showNodeMonitoringTab]);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;
    const mediaQuery = window.matchMedia('(max-width: 932px) and (max-height: 536px) and (orientation: landscape)');
    const syncOrientation = (matches: boolean) => setTabOrientation(matches ? 'vertical' : 'horizontal');
    const handleMediaChange = (event: MediaQueryListEvent) => syncOrientation(event.matches);
    syncOrientation(mediaQuery.matches);
    mediaQuery.addEventListener('change', handleMediaChange);
    return () => mediaQuery.removeEventListener('change', handleMediaChange);
  }, []);

  return (
    <Tabs
      value={activeTab}
      onValueChange={value => onTabChange(value as WorkbenchTab)}
      orientation={tabOrientation}
      data-active-tab={activeTab}
      data-visualization-fullscreen={isVisualizationFullscreen ? 'true' : 'false'}
      className={styles.tabsRoot}
    >
      <div className={styles.navigation}>
        <div className={styles.navigationPrimary}>
          {navigationLeadingAction && (
            <div className={styles.navigationLeadingAction}>
              {navigationLeadingAction}
            </div>
          )}
          <TabsList
            className={styles.tabList}
            data-tab-count={showNodeMonitoringTab ? '4' : '3'}
            aria-label={t('simulation2.title')}
          >
            <TabsTrigger
              ref={chatTriggerRef}
              value="chat"
              data-workbench-tab="chat"
              className={styles.tabTrigger}
              aria-label={t('simulation2.tabs.chat')}
              title={t('simulation2.tabs.chat')}
            >
              <MessageSquare className={styles.tabIcon} />
              <span className={styles.tabLabel}>{t('simulation2.tabs.chat')}</span>
            </TabsTrigger>
            <TabsTrigger
              ref={parametersTriggerRef}
              value="parameters"
              data-workbench-tab="parameters"
              className={styles.tabTrigger}
              aria-label={t('simulation2.tabs.parameters')}
              title={t('simulation2.tabs.parameters')}
            >
              <SlidersHorizontal className={styles.tabIcon} />
              <span className={styles.tabLabel}>{t('simulation2.tabs.parameters')}</span>
            </TabsTrigger>
            <TabsTrigger
              ref={resultsTriggerRef}
              value="results"
              data-workbench-tab="results"
              className={styles.tabTrigger}
              aria-label={resultsTabAccessibleLabel}
              title={resultsTabAccessibleLabel}
            >
              <FolderSearch className={styles.tabIcon} />
              <span className="flex min-w-0 items-center gap-1.5">
                <span className={styles.tabLabel}>{resultsTabLabel}</span>
                {simulationStatus && (
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${SIMULATION_STATUS_COLOR_META[simulationStatus].dotClassName}`}
                    aria-hidden="true"
                  />
                )}
              </span>
            </TabsTrigger>
            {showNodeMonitoringTab && (
              <TabsTrigger
                ref={nodesTriggerRef}
                value="nodeMonitoring"
                data-workbench-tab="nodeMonitoring"
                className={`${styles.tabTrigger} ${styles.advancedTab}`}
                aria-label={t('simulation2.tabs.nodes')}
                title={t('simulation2.tabs.nodes')}
              >
                <ServerCog className={styles.tabIcon} />
                <span className={styles.tabLabel}>{t('simulation2.tabs.nodes')}</span>
              </TabsTrigger>
            )}
          </TabsList>
        </div>
        {navigationTrailingActions && (
          <div className={styles.navigationTrailingActions}>
            {navigationTrailingActions}
          </div>
        )}
      </div>

      <div ref={tabContentFrameRef} className={styles.tabContentFrame}>
        <TabsContent
          value="chat"
          forceMount={visitedTabsRef.current.has('chat') ? true : undefined}
          className={styles.tabContent}
        >
          {visitedTabsRef.current.has('chat') ? chatView : null}
        </TabsContent>
        <TabsContent
          value="parameters"
          forceMount={visitedTabsRef.current.has('parameters') ? true : undefined}
          className={styles.tabContent}
        >
          {visitedTabsRef.current.has('parameters') ? parameterView : null}
        </TabsContent>
        <TabsContent
          value="results"
          forceMount={visitedTabsRef.current.has('results') ? true : undefined}
          className={styles.tabContent}
        >
          {visitedTabsRef.current.has('results') ? (
            <div className={styles.resultTabs}>
              <div className={styles.resultContentFrame}>
                <div className={styles.resultView}>
                  {visualizationView}
                </div>
              </div>
              <div
                className={styles.resultFooter}
                aria-hidden={isVisualizationFullscreen ? true : undefined}
              >
                {resultFooter}
              </div>
            </div>
          ) : null}
        </TabsContent>
        {showNodeMonitoringTab && (
          <TabsContent
            value="nodeMonitoring"
            forceMount={visitedTabsRef.current.has('nodeMonitoring') ? true : undefined}
            className={styles.tabContent}
          >
            {visitedTabsRef.current.has('nodeMonitoring') ? nodeMonitoringView : null}
          </TabsContent>
        )}
      </div>
    </Tabs>
  );
}
