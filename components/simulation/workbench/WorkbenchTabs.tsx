'use client';

import type {
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
  ReactNode,
} from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { usePersistentWorkbenchSize } from './usePersistentWorkbenchSize';
import {
  FolderSearch,
  MessageSquare,
  ServerCog,
  Settings,
  SlidersHorizontal,
} from 'lucide-react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { SimulationStatus } from '@/lib/api/simulations';
import { SIMULATION_STATUS_COLOR_META } from './simulationStatusPresentation';
import type { WorkbenchTab } from './types';
import { MOBILE_WORKBENCH_MEDIA_QUERY } from './useMobileWorkbenchPresentation';
import styles from './WorkbenchTabs.module.css';

const MOBILE_SETTINGS_TAB_VALUE = '__mobile-settings__';
const CHAT_PARAMETERS_HANDLE_SIZE_PX = 8;
const CHAT_PARAMETERS_MIN_PANE_PX = 96;
const CHAT_PARAMETERS_MAX_MIN_PANE_PX = 280;
const CHAT_PARAMETERS_KEYBOARD_STEP_PERCENT = 5;

interface ChatParametersSplitBounds {
  maximumPercent: number;
  minimumPercent: number;
}

function getChatParametersSplitBounds(containerWidth: number): ChatParametersSplitBounds {
  const availableWidth = Math.max(0, containerWidth - CHAT_PARAMETERS_HANDLE_SIZE_PX);
  if (availableWidth === 0) {
    return { minimumPercent: 50, maximumPercent: 50 };
  }

  const minimumPaneWidth = Math.min(
    CHAT_PARAMETERS_MAX_MIN_PANE_PX,
    Math.max(CHAT_PARAMETERS_MIN_PANE_PX, availableWidth * 0.2),
    availableWidth / 2,
  );
  const minimumPercent = (minimumPaneWidth / availableWidth) * 100;

  return {
    minimumPercent,
    maximumPercent: 100 - minimumPercent,
  };
}

function clampChatParametersSplitPercent(percent: number, containerWidth: number): number {
  const bounds = getChatParametersSplitBounds(containerWidth);
  return Math.min(Math.max(percent, bounds.minimumPercent), bounds.maximumPercent);
}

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
  settingsView?: ReactNode;
  showNodeMonitoringTab?: boolean;
  isMobilePresentation?: boolean;
  layoutPersistenceEnabled?: boolean;
  mobileTitle?: string | null;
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
  settingsView = null,
  showNodeMonitoringTab = false,
  isMobilePresentation = false,
  layoutPersistenceEnabled = true,
  mobileTitle = null,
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
  const chatParametersSplitRef = useRef<HTMLDivElement | null>(null);
  const stopChatParametersResizeRef = useRef<(() => void) | null>(null);
  const [isMobileSettingsOpen, setIsMobileSettingsOpen] = useState(false);
  const [preferredChatPanePercent, setChatPanePercent] = usePersistentWorkbenchSize('chatPanePercent', 50, layoutPersistenceEnabled);
  const [chatParametersWidth, setChatParametersWidth] = useState(0);
  const chatPanePercent = clampChatParametersSplitPercent(preferredChatPanePercent, chatParametersWidth);
  const selectedPrimaryTab: WorkbenchTab = !isMobilePresentation && activeTab === 'parameters'
    ? 'chat'
    : activeTab;
  const previousActiveTabRef = useRef(selectedPrimaryTab);
  const restoreNodeMonitoringAfterCompactRef = useRef(false);
  const resultsTabLabel = t('simulation2.tabs.run');
  const activeTabLabel = isMobileSettingsOpen
    ? t('simulation2.settings.title')
    : selectedPrimaryTab === 'chat'
      ? t(isMobilePresentation ? 'simulation2.tabs.chat' : 'simulation2.tabs.chatParameters')
      : selectedPrimaryTab === 'parameters'
        ? t('simulation2.tabs.parameters')
        : selectedPrimaryTab === 'nodeMonitoring'
          ? t('simulation2.tabs.nodes')
          : resultsTabLabel;
  const selectedSimulationStatusLabel = simulationStatus
    ? t(`simulation2.status.${simulationStatus}`)
    : null;
  const resultsTabAccessibleLabel = selectedSimulationStatusLabel
    ? `${resultsTabLabel}: ${selectedSimulationStatusLabel}`
    : resultsTabLabel;

  visitedTabsRef.current.add(selectedPrimaryTab);

  useEffect(() => {
    const activeElement = document.activeElement;
    const primaryTabChanged = previousActiveTabRef.current !== selectedPrimaryTab;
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
      const trigger = selectedPrimaryTab === 'chat'
        ? chatTriggerRef.current
        : selectedPrimaryTab === 'parameters'
          ? parametersTriggerRef.current
          : selectedPrimaryTab === 'results'
            ? resultsTriggerRef.current
            : nodesTriggerRef.current;
      trigger?.focus({ preventScroll: true });
    }

    if (primaryTabChanged) setIsMobileSettingsOpen(false);

    previousActiveTabRef.current = selectedPrimaryTab;
  }, [selectedPrimaryTab]);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;

    const mediaQuery = window.matchMedia(
      '(min-width: 768px) and (max-width: 1279px) and (min-height: 537px)',
    );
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

    const mediaQuery = window.matchMedia(MOBILE_WORKBENCH_MEDIA_QUERY);
    const closeDesktopOnlySettingsPage = (matches: boolean) => {
      if (!matches) setIsMobileSettingsOpen(false);
    };
    const handleMediaChange = (event: MediaQueryListEvent) => {
      closeDesktopOnlySettingsPage(event.matches);
    };

    closeDesktopOnlySettingsPage(mediaQuery.matches);
    mediaQuery.addEventListener('change', handleMediaChange);
    return () => mediaQuery.removeEventListener('change', handleMediaChange);
  }, [isMobilePresentation]);

  useEffect(() => {
    const splitElement = chatParametersSplitRef.current;
    if (!splitElement) return undefined;

    const reportWidth = () => {
      const width = splitElement.getBoundingClientRect().width;
      if (width <= 0) return;

      setChatParametersWidth(current => current === width ? current : width);
    };

    reportWidth();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', reportWidth);
      return () => window.removeEventListener('resize', reportWidth);
    }

    const resizeObserver = new ResizeObserver(entries => {
      const entry = entries[0];
      if (!entry || entry.contentRect.width <= 0) return;

      const width = entry.contentRect.width;
      setChatParametersWidth(current => current === width ? current : width);
    });
    resizeObserver.observe(splitElement);

    return () => resizeObserver.disconnect();
  }, [isMobilePresentation]);

  useEffect(() => () => {
    stopChatParametersResizeRef.current?.();
  }, []);

  const beginChatParametersResize = useCallback((
    event: ReactPointerEvent<HTMLButtonElement>,
  ) => {
    event.preventDefault();
    event.currentTarget.focus();
    const splitElement = chatParametersSplitRef.current;
    if (!splitElement) return;

    stopChatParametersResizeRef.current?.();
    const previousCursor = document.body.style.cursor;
    const previousUserSelect = document.body.style.userSelect;
    let isResizing = true;
    const handleMove = (moveEvent: PointerEvent) => {
      const bounds = splitElement.getBoundingClientRect();
      const availableWidth = bounds.width - CHAT_PARAMETERS_HANDLE_SIZE_PX;
      if (availableWidth <= 0) return;

      const chatPaneWidth = moveEvent.clientX
        - bounds.left
        - CHAT_PARAMETERS_HANDLE_SIZE_PX / 2;
      const nextPercent = (chatPaneWidth / availableWidth) * 100;
      setChatPanePercent(clampChatParametersSplitPercent(nextPercent, bounds.width));
    };
    const stopResize = () => {
      if (!isResizing) return;
      isResizing = false;
      document.removeEventListener('pointermove', handleMove);
      document.removeEventListener('pointerup', stopResize);
      document.removeEventListener('pointercancel', stopResize);
      window.removeEventListener('blur', stopResize);
      document.body.style.cursor = previousCursor;
      document.body.style.userSelect = previousUserSelect;
      if (stopChatParametersResizeRef.current === stopResize) {
        stopChatParametersResizeRef.current = null;
      }
    };

    stopChatParametersResizeRef.current = stopResize;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    document.addEventListener('pointermove', handleMove);
    document.addEventListener('pointerup', stopResize, { once: true });
    document.addEventListener('pointercancel', stopResize, { once: true });
    window.addEventListener('blur', stopResize, { once: true });
    handleMove(event.nativeEvent);
  }, [setChatPanePercent]);

  const handleChatParametersResizeKeyDown = useCallback((
    event: ReactKeyboardEvent<HTMLButtonElement>,
  ) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();

    const width = chatParametersSplitRef.current?.getBoundingClientRect().width
      ?? chatParametersWidth;
    const bounds = getChatParametersSplitBounds(width);
    if (event.key === 'Home') {
      setChatPanePercent(bounds.minimumPercent);
      return;
    }
    if (event.key === 'End') {
      setChatPanePercent(bounds.maximumPercent);
      return;
    }

    const delta = event.key === 'ArrowLeft'
      ? -CHAT_PARAMETERS_KEYBOARD_STEP_PERCENT
      : CHAT_PARAMETERS_KEYBOARD_STEP_PERCENT;
    setChatPanePercent(percent => clampChatParametersSplitPercent(percent + delta, width));
  }, [chatParametersWidth, setChatPanePercent]);

  const chatParametersSplitBounds = getChatParametersSplitBounds(chatParametersWidth);

  return (
    <Tabs
      value={isMobileSettingsOpen ? MOBILE_SETTINGS_TAB_VALUE : selectedPrimaryTab}
      onValueChange={value => {
        if (value === MOBILE_SETTINGS_TAB_VALUE) {
          setIsMobileSettingsOpen(true);
          return;
        }
        setIsMobileSettingsOpen(false);
        onTabChange(value as WorkbenchTab);
      }}
      orientation="horizontal"
      data-active-tab={selectedPrimaryTab}
      data-visualization-fullscreen={isVisualizationFullscreen ? 'true' : 'false'}
      className={styles.tabsRoot}
    >
      <div className={styles.navigation} data-workbench-top-bar="true">
        <div className={styles.navigationPrimary}>
          {navigationLeadingAction && (
            <div className={styles.navigationLeadingAction}>
              {navigationLeadingAction}
            </div>
          )}
          <div className={styles.mobileIdentity}>
            <strong title={mobileTitle || t('simulation2.title')}>
              {mobileTitle || t('simulation2.title')}
            </strong>
            <span>{activeTabLabel}</span>
          </div>
          <TabsList
            className={styles.tabList}
            data-tab-count={showNodeMonitoringTab ? '5' : '4'}
            data-workbench-bottom-navigation="true"
            aria-label={t('simulation2.title')}
          >
            <TabsTrigger
              ref={chatTriggerRef}
              value="chat"
              data-workbench-tab="chat"
              className={styles.tabTrigger}
              aria-label={t(isMobilePresentation
                ? 'simulation2.tabs.chat'
                : 'simulation2.tabs.chatParameters')}
              title={t(isMobilePresentation
                ? 'simulation2.tabs.chat'
                : 'simulation2.tabs.chatParameters')}
            >
              <MessageSquare className={styles.tabIcon} />
              <span className={styles.tabLabel}>
                {t(isMobilePresentation
                  ? 'simulation2.tabs.chat'
                  : 'simulation2.tabs.chatParameters')}
              </span>
            </TabsTrigger>
            <TabsTrigger
              ref={parametersTriggerRef}
              value="parameters"
              data-workbench-tab="parameters"
              className={`${styles.tabTrigger} ${styles.mobileOnlyTab}`}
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
              <span className={`${styles.tabMetadata} flex min-w-0 items-center gap-1.5`}>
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
            <TabsTrigger
              value={MOBILE_SETTINGS_TAB_VALUE}
              className={`${styles.tabTrigger} ${styles.mobileOnlyTab}`}
              aria-label={t('simulation2.settings.title')}
              title={t('simulation2.settings.title')}
            >
              <Settings className={styles.tabIcon} />
              <span className={styles.tabLabel}>{t('simulation2.settings.title')}</span>
            </TabsTrigger>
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
          {visitedTabsRef.current.has('chat') ? (
            isMobilePresentation ? (
              <div className={styles.mobileSinglePane} data-workbench-pane="chat">
                {chatView}
              </div>
            ) : (
              <div
                ref={chatParametersSplitRef}
                className={styles.chatParametersView}
                style={{
                  gridTemplateColumns: `minmax(0, ${chatPanePercent}fr) ${CHAT_PARAMETERS_HANDLE_SIZE_PX}px minmax(0, ${100 - chatPanePercent}fr)`,
                }}
              >
                <div className={styles.chatParametersPane} data-workbench-pane="chat">
                  {chatView}
                </div>
                <button
                  type="button"
                  className={styles.chatParametersResizeHandle}
                  aria-label={t('simulation2.tabs.resizeChatParameters')}
                  aria-orientation="vertical"
                  aria-valuemin={Math.round(chatParametersSplitBounds.minimumPercent)}
                  aria-valuemax={Math.round(chatParametersSplitBounds.maximumPercent)}
                  aria-valuenow={Math.round(chatPanePercent)}
                  aria-valuetext={`${t('simulation2.tabs.chat')} ${Math.round(chatPanePercent)}%, ${t('simulation2.tabs.parameters')} ${Math.round(100 - chatPanePercent)}%`}
                  role="separator"
                  onPointerDown={beginChatParametersResize}
                  onKeyDown={handleChatParametersResizeKeyDown}
                />
                <div
                  className={styles.chatParametersPane}
                  data-workbench-pane="parameters"
                >
                  {parameterView}
                </div>
              </div>
            )
          ) : null}
        </TabsContent>
        {isMobilePresentation && (
          <TabsContent
            value="parameters"
            forceMount={visitedTabsRef.current.has('parameters') ? true : undefined}
            className={styles.tabContent}
          >
            {visitedTabsRef.current.has('parameters') ? (
              <div className={styles.mobileSinglePane} data-workbench-pane="parameters">
                {parameterView}
              </div>
            ) : null}
          </TabsContent>
        )}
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
            className={`${styles.tabContent} ${styles.nodeMonitoringContent}`}
            data-workbench-node-scroll="true"
          >
            {visitedTabsRef.current.has('nodeMonitoring') ? nodeMonitoringView : null}
          </TabsContent>
        )}
        <TabsContent
          value={MOBILE_SETTINGS_TAB_VALUE}
          className={`${styles.tabContent} ${styles.mobileSettingsContent}`}
        >
          {isMobileSettingsOpen ? settingsView : null}
        </TabsContent>
      </div>
    </Tabs>
  );
}
