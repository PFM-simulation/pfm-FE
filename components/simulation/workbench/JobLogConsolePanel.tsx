'use client';

import {
  useCallback,
  useLayoutEffect,
  useRef,
  type UIEvent,
} from 'react';
import {
  Loader2,
  RefreshCw,
  ScrollText,
  TriangleAlert,
  X,
} from 'lucide-react';

import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import type { JobLogViewModel } from './jobLogMemoryCache';
import {
  JobLogTargetSelect,
  type JobLogTargetOption,
} from './JobLogTargetSelect';
import { WorkbenchBottomPanel } from './WorkbenchBottomPanel';
import styles from './JobLogConsolePanel.module.css';

interface JobLogConsolePanelProps {
  presentation?: 'inline' | 'mobile-sheet';
  open: boolean;
  onOpenChange: (open: boolean) => void;
  jobId: string | null;
  jobTargets: JobLogTargetOption[];
  selectedJobTargetId: string | null;
  automaticJobTargetId: string | null;
  isJobTargetsLoading: boolean;
  jobTargetsError: string | null;
  data: JobLogViewModel | null;
  error: unknown | null;
  olderError: unknown | null;
  isLoading: boolean;
  isRefreshing: boolean;
  isLoadingOlder: boolean;
  isFollowing: boolean;
  hasOlder: boolean;
  olderLoadVersion: number;
  onJobTargetChange: (jobId: string | null) => void;
  onRefresh: () => void | Promise<void>;
  onLoadOlder: () => Promise<boolean>;
}

interface PrependScrollAnchor {
  scrollHeight: number;
  scrollTop: number;
  olderLoadVersion: number;
}

const BOTTOM_FOLLOW_THRESHOLD_PX = 32;

/** Presents the hook-owned log view model and owns scroll-only UI behavior. */
export function JobLogConsolePanel({
  presentation = 'inline',
  open,
  onOpenChange,
  jobId,
  jobTargets,
  selectedJobTargetId,
  automaticJobTargetId,
  isJobTargetsLoading,
  jobTargetsError,
  data,
  error,
  olderError,
  isLoading,
  isRefreshing,
  isLoadingOlder,
  isFollowing,
  hasOlder,
  olderLoadVersion,
  onJobTargetChange,
  onRefresh,
  onLoadOlder,
}: JobLogConsolePanelProps) {
  const { t } = useOptionalLanguage();
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const previousJobIdRef = useRef<string | null>(null);
  const shouldFollowBottomRef = useRef(true);
  const prependAnchorRef = useRef<PrependScrollAnchor | null>(null);
  const olderRequestPendingRef = useRef(false);
  const showInitialLoading = !!jobId && isLoading && data === null;
  const showManualRefreshPrompt = !!jobId && !data && !isLoading && !error;
  const showEmptyLog = !!data && data.log.length === 0;

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    const jobChanged = previousJobIdRef.current !== jobId;
    if (jobChanged) {
      previousJobIdRef.current = jobId;
      prependAnchorRef.current = null;
      shouldFollowBottomRef.current = true;
      viewport.scrollTop = viewport.scrollHeight;
      return;
    }

    const prependAnchor = prependAnchorRef.current;
    if (prependAnchor) {
      if (olderLoadVersion <= prependAnchor.olderLoadVersion) {
        if (!isLoadingOlder) prependAnchorRef.current = null;
        return;
      }

      viewport.scrollTop = (
        viewport.scrollHeight
        - prependAnchor.scrollHeight
        + prependAnchor.scrollTop
      );
      prependAnchorRef.current = isLoadingOlder
        ? {
            scrollHeight: viewport.scrollHeight,
            scrollTop: viewport.scrollTop,
            olderLoadVersion,
          }
        : null;
      shouldFollowBottomRef.current = false;
      return;
    }

    if (shouldFollowBottomRef.current) {
      viewport.scrollTop = viewport.scrollHeight;
    }
  }, [
    data?.loadedSectionCount,
    data?.log,
    isLoadingOlder,
    jobId,
    olderLoadVersion,
  ]);

  const requestOlderLogs = useCallback(() => {
    const viewport = viewportRef.current;
    if (
      !viewport
      || !hasOlder
      || isLoadingOlder
      || olderRequestPendingRef.current
    ) return;

    prependAnchorRef.current = {
      scrollHeight: viewport.scrollHeight,
      scrollTop: viewport.scrollTop,
      olderLoadVersion,
    };
    olderRequestPendingRef.current = true;
    void onLoadOlder()
      .then(loaded => {
        if (!loaded) prependAnchorRef.current = null;
      })
      .finally(() => {
        olderRequestPendingRef.current = false;
      });
  }, [hasOlder, isLoadingOlder, olderLoadVersion, onLoadOlder]);

  const handleViewportScroll = useCallback((event: UIEvent<HTMLDivElement>) => {
    const viewport = event.currentTarget;
    const currentScrollTop = viewport.scrollTop;
    const distanceFromBottom = (
      viewport.scrollHeight
      - viewport.clientHeight
      - currentScrollTop
    );
    shouldFollowBottomRef.current = distanceFromBottom <= BOTTOM_FOLLOW_THRESHOLD_PX;
  }, []);

  const headerControls = (
    <div className={styles.headerControls}>
      <JobLogTargetSelect
        options={jobTargets}
        selectedJobId={selectedJobTargetId}
        automaticJobId={automaticJobTargetId}
        isLoading={isJobTargetsLoading}
        error={jobTargetsError}
        onSelectedJobChange={onJobTargetChange}
      />
      <button
        type="button"
        className={styles.refreshButton}
        disabled={!jobId || isLoading || isRefreshing || isLoadingOlder}
        title={t('simulation2.jobLog.refresh')}
        aria-label={t('simulation2.jobLog.refresh')}
        onClick={() => void onRefresh()}
      >
        {isLoading || isRefreshing ? (
          <Loader2 className={styles.spinningIcon} aria-hidden="true" />
        ) : (
          <RefreshCw aria-hidden="true" />
        )}
      </button>
    </div>
  );

  const consoleContent = (
    <div className={styles.consoleRoot}>
      {data && (
          <div className={styles.metadata} aria-label={t('simulation2.jobLog.metadata')}>
            <span
              className={styles.followingStatus}
              data-following={isFollowing && !error ? 'true' : 'false'}
            >
              <span className={styles.statusDot} aria-hidden="true" />
              {error
                ? t('simulation2.jobLog.followError')
                : isFollowing
                  ? t('simulation2.jobLog.following')
                  : t('simulation2.jobLog.snapshotLoaded')}
            </span>
            <span>
              {t('simulation2.jobLog.total')} {data.totalLines}
              {t('simulation2.jobLog.linesUnit')}
            </span>
          </div>
        )}

        {error && (
          <div className={styles.errorNotice}>
            <ApiErrorNotice
              error={error}
              title={t('simulation2.jobLog.loadFailed')}
              compact
            />
          </div>
        )}

        <div className={styles.viewportShell}>
          <div
            ref={viewportRef}
            className={styles.logViewport}
            onScroll={handleViewportScroll}
          >
            {!jobId && (
              <div className={styles.message} role="status">
                {t('simulation2.jobLog.noJobDescription')}
              </div>
            )}

            {showInitialLoading && (
              <div className={styles.message} role="status" aria-live="polite">
                <Loader2 className={styles.spinningIcon} aria-hidden="true" />
                {t('simulation2.jobLog.loading')}
              </div>
            )}

            {showManualRefreshPrompt && (
              <div className={styles.message} role="status">
                {t('simulation2.jobLog.manualRefreshPrompt')}
              </div>
            )}

            {data?.log && (
              <pre
                className={styles.logContent}
                aria-label={t('simulation2.jobLog.content')}
                tabIndex={0}
              >
                {data.log}
              </pre>
            )}

            {showEmptyLog && (
              <div className={styles.message} role="status">
                {t('simulation2.jobLog.empty')}
              </div>
            )}
          </div>

          {hasOlder && !isLoadingOlder && !olderError && (
            <div className={styles.olderLoadAction}>
              <button type="button" className={styles.olderRetryButton} onClick={requestOlderLogs}>
                {t('simulation2.jobLog.loadOlder')}
              </button>
            </div>
          )}

          {isLoadingOlder && (
            <div
              className={styles.olderLoading}
              role="status"
              aria-live="polite"
            >
              <Loader2 className={styles.spinningIcon} aria-hidden="true" />
              {t('simulation2.jobLog.loadingOlder')}
            </div>
          )}

          {olderError && !isLoadingOlder && (
            <div className={styles.olderLoadError} role="alert">
              <TriangleAlert aria-hidden="true" />
              <span>{t('simulation2.jobLog.loadingOlderFailed')}</span>
              <button
                type="button"
                className={styles.olderRetryButton}
                onClick={requestOlderLogs}
              >
                {t('simulation2.jobLog.retryOlder')}
              </button>
            </div>
          )}
        </div>
    </div>
  );

  if (presentation === 'mobile-sheet') {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetTrigger asChild>
          <button
            type="button"
            className={styles.mobileTrigger}
            data-mobile-job-log-trigger="true"
            aria-label={t('simulation2.jobLog.title')}
            title={t('simulation2.jobLog.title')}
          >
            <ScrollText aria-hidden="true" />
            <span>{t('simulation2.jobLog.title')}</span>
          </button>
        </SheetTrigger>
        <SheetContent
          side="bottom"
          className={styles.mobileSheet}
          overlayClassName="bg-slate-950/40 backdrop-blur-none"
        >
          <SheetHeader className={styles.mobileSheetHeader}>
            <div className={styles.mobileSheetTitleRow}>
              <SheetTitle className={styles.mobileSheetTitle}>
                {t('simulation2.jobLog.title')}
              </SheetTitle>
              <SheetClose asChild>
                <button
                  type="button"
                  className={styles.mobileSheetClose}
                  title={t('simulation2.close')}
                  aria-label={t('simulation2.close')}
                >
                  <X aria-hidden="true" />
                </button>
              </SheetClose>
            </div>
            <SheetDescription className="sr-only">
              {t('simulation2.jobLog.content')}
            </SheetDescription>
          </SheetHeader>
          <div className={styles.mobileSheetControls}>{headerControls}</div>
          <div className={styles.mobileSheetContent}>{consoleContent}</div>
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <WorkbenchBottomPanel
      title={t('simulation2.jobLog.title')}
      resizeAriaLabel={t('simulation2.jobLog.resize')}
      open={open}
      onOpenChange={onOpenChange}
      initialHeight={200}
      minHeight={160}
      headerActions={open ? headerControls : null}
      contentClassName={styles.panelContent}
    >
      {consoleContent}
    </WorkbenchBottomPanel>
  );
}
