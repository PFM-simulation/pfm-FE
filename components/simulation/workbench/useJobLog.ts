'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import {
  getJobLogRecentLines,
  getJobLogSection,
  getJobLogSectionCount,
  getJobLogUpdates,
  isJobLogUnavailableError,
  type JobLogSectionResponse,
  type JobLogUpdateResponse,
} from '@/lib/api/jobs';
import {
  subscribeJobMonitor,
  type JobMonitorEvent,
  type JobMonitorLogSectionEvent,
  type JobMonitorLogUpdatesEvent,
} from '@/lib/api/jobMonitor';
import {
  WebSocketClientError,
  type WebSocketSubscription,
} from '@/lib/api/websocket';
import {
  applyLatestJobLogSectionSnapshot,
  appendLatestJobLogEvents,
  getJobLogMemoryCache,
  getNextOlderJobLogSectionIndex,
  hasOlderJobLogSections,
  readJobLogViewModel,
  resetJobLogMemoryCache,
  type JobLogMemoryCacheEntry,
  type JobLogViewModel,
} from './jobLogMemoryCache';
import {
  loadJobLogLineWindow,
  synchronizeJobLogSnapshot,
} from './jobLogSnapshotService';

interface UseJobLogOptions {
  jobId: string | null;
  enabled: boolean;
  follow: boolean;
  manualRefreshOnly?: boolean;
}

export interface JobLogState {
  data: JobLogViewModel | null;
  error: unknown | null;
  olderError: unknown | null;
  isLoading: boolean;
  isRefreshing: boolean;
  isLoadingOlder: boolean;
  hasOlder: boolean;
  olderLoadVersion: number;
}

interface JobLogInternalState extends JobLogState {
  targetJobId: string | null;
}

const EMPTY_JOB_LOG_STATE: JobLogState = {
  data: null,
  error: null,
  olderError: null,
  isLoading: false,
  isRefreshing: false,
  isLoadingOlder: false,
  hasOlder: false,
  olderLoadVersion: 0,
};

const INITIAL_JOB_LOG_STATE: JobLogInternalState = {
  targetJobId: null,
  ...EMPTY_JOB_LOG_STATE,
};

const JOB_LOG_MAX_CURSOR_BATCHES_PER_SYNC = 100;
const JOB_LOG_MONITOR_CONTRACT_ERROR_CODES: ReadonlySet<string> = new Set([
  'UPSTREAM_MESSAGE_CONTRACT_ERROR',
  'UPSTREAM_MESSAGE_FORMAT_ERROR',
  'WEBSOCKET_MESSAGE_CONTRACT_ERROR',
  'WEBSOCKET_MESSAGE_FORMAT_ERROR',
]);
type ReadUpdates = (cursor: string) => Promise<JobLogUpdateResponse>;
type JobLogCursorSyncResult = 'applied' | 'resync' | 'reset';

async function synchronizeJobLogCursor(
  cache: JobLogMemoryCacheEntry,
  initialCursor: string,
  readUpdates: ReadUpdates,
): Promise<JobLogCursorSyncResult> {
  const visitedCursors = new Set<string>();
  let cursor = initialCursor;

  for (
    let batchIndex = 0;
    batchIndex < JOB_LOG_MAX_CURSOR_BATCHES_PER_SYNC;
    batchIndex += 1
  ) {
    if (visitedCursors.has(cursor)) return 'resync';
    visitedCursors.add(cursor);

    const update = await readUpdates(cursor);
    if (update.reset) return 'reset';
    if (update.events.some(event => event.type !== 'append')) return 'resync';
    if (update.events.some(event => event.type === 'append' && event.complete)) {
      // Completion changes `/log/sections`; refresh count and current together
      // instead of applying the final content against a stale latest index.
      return 'resync';
    }

    const appended = appendLatestJobLogEvents(
      cache,
      update.events.filter(event => event.type === 'append'),
      update.next_cursor,
      update.has_more,
    );
    if (!appended) return 'resync';
    if (!update.has_more) return 'applied';
    if (!update.next_cursor) return 'resync';

    cursor = update.next_cursor;
  }

  return 'resync';
}

function toJobLogSectionResponse(
  event: JobMonitorLogSectionEvent,
): JobLogSectionResponse {
  return {
    section_id: event.section_id,
    section: event.section,
    log: event.log,
    total_lines: event.total_lines,
    complete: event.complete,
    revision: event.revision,
    cursor: event.cursor,
    has_more: event.has_more,
  };
}

function toJobLogUpdateResponse(
  event: JobMonitorLogUpdatesEvent,
): JobLogUpdateResponse {
  return {
    events: event.events.map(item => item.type === 'append'
      ? {
          type: 'append',
          section_id: item.section_id,
          content: item.content,
          total_lines: item.total_lines,
          complete: item.complete,
          revision: item.revision,
        }
      : { type: item.type }),
    next_cursor: event.next_cursor,
    reset: event.reset,
    has_more: event.has_more,
  };
}

function toJobMonitorApplicationError(
  event: Extract<JobMonitorEvent, { type: 'error' }>,
): WebSocketClientError {
  return new WebSocketClientError(event.code, event.message);
}

/**
 * Owns REST section bootstrap/history and event-driven Job monitor updates.
 * External DTOs never cross the view-model boundary.
 */
export function useJobLog({
  jobId,
  enabled,
  follow,
  manualRefreshOnly = false,
}: UseJobLogOptions) {
  const [state, setState] = useState<JobLogInternalState>(INITIAL_JOB_LOG_STATE);
  const requestGenerationRef = useRef(0);
  const lifecycleControllerRef = useRef<AbortController | null>(null);
  const refreshPromiseRef = useRef<Promise<void> | null>(null);
  const olderPromiseRef = useRef<Promise<boolean> | null>(null);
  const sectionRequestPromisesRef = useRef<
    Map<number, Promise<JobLogSectionResponse>>
  >(new Map());
  const monitorSubscriptionRef = useRef<WebSocketSubscription | null>(null);
  const monitorEventPromiseRef = useRef<Promise<void>>(Promise.resolve());
  const recoveryPromiseRef = useRef<Promise<void> | null>(null);
  const synchronizeRef = useRef<() => Promise<void>>(() => Promise.resolve());

  const readSectionSingleFlight = useCallback((
    targetJobId: string,
    sectionIndex: number,
    signal: AbortSignal,
  ): Promise<JobLogSectionResponse> => {
    const requests = sectionRequestPromisesRef.current;
    const inFlight = requests.get(sectionIndex);
    if (inFlight) return inFlight;

    const request = getJobLogSection(
      targetJobId,
      sectionIndex,
      { signal },
    ).finally(() => {
      if (requests.get(sectionIndex) === request) {
        requests.delete(sectionIndex);
      }
    });
    requests.set(sectionIndex, request);
    return request;
  }, []);

  const synchronize = useCallback((): Promise<void> => {
    if (!enabled || !jobId) return Promise.resolve();
    if (olderPromiseRef.current) {
      return olderPromiseRef.current.then(() => synchronizeRef.current());
    }
    if (refreshPromiseRef.current) return refreshPromiseRef.current;

    const generation = requestGenerationRef.current;
    const controller = lifecycleControllerRef.current;
    if (!controller || controller.signal.aborted) return Promise.resolve();

    const cache = getJobLogMemoryCache(jobId);
    const ensureCurrentRequest = () => {
      if (
        controller.signal.aborted
        || requestGenerationRef.current !== generation
      ) throw new Error('job log request was superseded.');
    };
    const readSection = async (sectionIndex: number) => {
      const response = await readSectionSingleFlight(
        jobId,
        sectionIndex,
        controller.signal,
      );
      ensureCurrentRequest();
      return response;
    };
    const readSectionCount = async () => {
      const response = await getJobLogSectionCount(
        jobId,
        { signal: controller.signal },
      );
      ensureCurrentRequest();
      return response.total_sections;
    };
    setState(current => ({
      ...current,
      error: null,
      isLoading: current.data === null,
      isRefreshing: current.data !== null,
    }));

    const requestPromise = (async () => {
      let synchronizedData: JobLogViewModel | undefined;
      const snapshotResult = await synchronizeJobLogSnapshot(
        cache,
        readSectionCount,
        readSection,
        isJobLogUnavailableError,
        () => {
          if (
            controller.signal.aborted
            || requestGenerationRef.current !== generation
          ) return;

          setState(current => ({
            ...current,
            data: readJobLogViewModel(cache),
            error: null,
            isLoading: false,
            isRefreshing: true,
            hasOlder: hasOlderJobLogSections(cache),
          }));
        },
      );
      const snapshotOlderError = snapshotResult.olderError;

      const cachedSnapshot = readJobLogViewModel(cache);
      if (cachedSnapshot?.loadedSectionCount === 0) {
        try {
          const recentLines = await getJobLogRecentLines(
            jobId,
            undefined,
            { signal: controller.signal },
          );
          ensureCurrentRequest();
          synchronizedData = {
            jobId,
            log: recentLines.log,
            totalLines: recentLines.total_lines,
            loadedSectionCount: 0,
          };
        } catch (recentLinesError) {
          if (!isJobLogUnavailableError(recentLinesError)) {
            throw recentLinesError;
          }
          synchronizedData = cachedSnapshot;
        }
      }

      if (
        controller.signal.aborted
        || requestGenerationRef.current !== generation
      ) return;

      setState(current => ({
        ...current,
        data: synchronizedData ?? readJobLogViewModel(cache),
        error: null,
        olderError: snapshotOlderError === undefined
          ? current.olderError
          : snapshotOlderError,
        isLoading: false,
        isRefreshing: false,
        hasOlder: hasOlderJobLogSections(cache),
      }));
    })()
      .catch(error => {
        if (
          controller.signal.aborted
          || requestGenerationRef.current !== generation
        ) return;

        setState(current => ({
          ...current,
          error,
          isLoading: false,
          isRefreshing: false,
        }));
      })
      .finally(() => {
        if (refreshPromiseRef.current === requestPromise) {
          refreshPromiseRef.current = null;
        }
      });

    refreshPromiseRef.current = requestPromise;
    return requestPromise;
  }, [
    enabled,
    jobId,
    readSectionSingleFlight,
  ]);

  useEffect(() => {
    synchronizeRef.current = synchronize;
  }, [synchronize]);

  useEffect(() => {
    requestGenerationRef.current += 1;
    const generation = requestGenerationRef.current;
    monitorSubscriptionRef.current?.cleanup();
    monitorSubscriptionRef.current = null;
    lifecycleControllerRef.current?.abort();
    refreshPromiseRef.current = null;
    olderPromiseRef.current = null;
    recoveryPromiseRef.current = null;
    monitorEventPromiseRef.current = Promise.resolve();
    sectionRequestPromisesRef.current = new Map();

    if (!enabled || !jobId) {
      lifecycleControllerRef.current = null;
      setState(INITIAL_JOB_LOG_STATE);
      return undefined;
    }

    const cache = getJobLogMemoryCache(jobId);
    const cachedData = readJobLogViewModel(cache);
    const controller = new AbortController();
    lifecycleControllerRef.current = controller;
    const isCurrentLifecycle = () => (
      !controller.signal.aborted
      && requestGenerationRef.current === generation
    );
    const publishMonitorError = (error: unknown) => {
      if (!isCurrentLifecycle()) return;

      setState(current => ({
        ...current,
        error,
      }));
    };
    const publishMonitorCache = (): boolean => {
      if (!isCurrentLifecycle()) return false;

      const data = readJobLogViewModel(cache);
      if (!data) return false;
      setState(current => ({
        ...current,
        data,
        error: null,
        isLoading: false,
        isRefreshing: false,
        hasOlder: hasOlderJobLogSections(cache),
      }));
      return true;
    };
    const readUpdates = async (cursor: string) => {
      const response = await getJobLogUpdates(
        jobId,
        cursor,
        { signal: controller.signal },
      );
      if (!isCurrentLifecycle()) {
        throw new Error('job log request was superseded.');
      }
      return response;
    };
    const recoverStrictSnapshot = (shouldReset: boolean): Promise<void> => {
      if (!isCurrentLifecycle()) return Promise.resolve();
      if (recoveryPromiseRef.current) return recoveryPromiseRef.current;

      if (shouldReset) {
        resetJobLogMemoryCache(cache);
        setState(current => ({
          ...current,
          data: null,
          isLoading: true,
          isRefreshing: false,
        }));
      }

      const pendingRefresh = refreshPromiseRef.current;
      const recoveryPromise = Promise.resolve(pendingRefresh)
        .catch(() => undefined)
        .then(() => {
          if (!isCurrentLifecycle()) return;
          return synchronizeRef.current();
        })
        .finally(() => {
          if (recoveryPromiseRef.current === recoveryPromise) {
            recoveryPromiseRef.current = null;
          }
        });
      recoveryPromiseRef.current = recoveryPromise;
      return recoveryPromise;
    };
    const continueFromCursor = async (
      cursor: string,
    ): Promise<boolean> => {
      let result: JobLogCursorSyncResult;

      try {
        result = await synchronizeJobLogCursor(cache, cursor, readUpdates);
      } catch (error) {
        if (!isCurrentLifecycle()) return false;
        publishMonitorError(error);
        await recoverStrictSnapshot(false);
        return false;
      }

      if (result === 'applied') return true;
      await recoverStrictSnapshot(true);
      return false;
    };
    const applyMonitorEvent = async (event: JobMonitorEvent): Promise<void> => {
      const pendingRefresh = refreshPromiseRef.current;
      if (pendingRefresh) await pendingRefresh;
      if (!isCurrentLifecycle()) return;

      if (event.type === 'error') {
        const applicationError = toJobMonitorApplicationError(event);
        if (JOB_LOG_MONITOR_CONTRACT_ERROR_CODES.has(applicationError.code)) {
          await recoverStrictSnapshot(true);
        }
        throw applicationError;
      }
      if (event.type === 'subscribed') {
        setState(current => ({ ...current, error: null }));
        return;
      }
      if (event.type === 'log_section') {
        const applied = applyLatestJobLogSectionSnapshot(
          cache,
          toJobLogSectionResponse(event),
        );
        if (!applied) {
          await recoverStrictSnapshot(true);
          return;
        }
        if (
          event.has_more
          && !await continueFromCursor(event.cursor)
        ) return;
        if (!publishMonitorCache()) {
          await recoverStrictSnapshot(true);
        }
        return;
      }
      if (event.type !== 'log_updates') return;

      const update = toJobLogUpdateResponse(event);
      if (update.reset) {
        await recoverStrictSnapshot(true);
        return;
      }
      if (
        update.events.some(item => item.type !== 'append')
        || update.events.some(item => item.type === 'append' && item.complete)
      ) {
        await recoverStrictSnapshot(true);
        return;
      }

      const appended = appendLatestJobLogEvents(
        cache,
        update.events.filter(item => item.type === 'append'),
        update.next_cursor,
        update.has_more,
      );
      if (!appended) {
        await recoverStrictSnapshot(true);
        return;
      }
      if (update.has_more) {
        if (!update.next_cursor) {
          await recoverStrictSnapshot(true);
          return;
        }
        if (!await continueFromCursor(update.next_cursor)) return;
      }
      if (!publishMonitorCache()) {
        await recoverStrictSnapshot(true);
      }
    };
    const queueMonitorEvent = (event: JobMonitorEvent) => {
      const eventPromise = monitorEventPromiseRef.current
        .catch(() => undefined)
        .then(() => applyMonitorEvent(event))
        .catch(error => {
          publishMonitorError(error);
        });
      monitorEventPromiseRef.current = eventPromise;
    };
    const handleMonitorTransportError = (error: WebSocketClientError) => {
      // A retryable socket error is followed by the adapter's bounded reconnect.
      // Keep the REST snapshot visible until the monitor actually fails.
      if (error.retryable) return;
      publishMonitorError(error);
      if (!JOB_LOG_MONITOR_CONTRACT_ERROR_CODES.has(error.code)) return;

      const recoveryPromise = monitorEventPromiseRef.current
        .catch(() => undefined)
        .then(() => recoverStrictSnapshot(true))
        .then(() => {
          // A successful REST recovery does not make the terminated monitor
          // contract trustworthy again, so retain the transport error.
          publishMonitorError(error);
        })
        .catch(recoveryError => {
          publishMonitorError(recoveryError);
        });
      monitorEventPromiseRef.current = recoveryPromise;
    };

    setState({
      targetJobId: jobId,
      data: cachedData,
      error: null,
      olderError: null,
      isLoading: !manualRefreshOnly && cachedData === null,
      isRefreshing: !manualRefreshOnly && cachedData !== null,
      isLoadingOlder: false,
      hasOlder: hasOlderJobLogSections(cache),
      olderLoadVersion: 0,
    });
    if (!manualRefreshOnly) void synchronizeRef.current();

    let monitorSubscription: WebSocketSubscription | null = null;
    if (follow && !manualRefreshOnly) {
      try {
        monitorSubscription = subscribeJobMonitor(jobId, {
          sync: false,
          channels: ['log'],
          onEvent: queueMonitorEvent,
          onError: handleMonitorTransportError,
        });
        monitorSubscriptionRef.current = monitorSubscription;
      } catch (error) {
        publishMonitorError(error);
      }
    }

    return () => {
      if (requestGenerationRef.current === generation) {
        requestGenerationRef.current += 1;
      }
      monitorSubscription?.cleanup();
      if (monitorSubscriptionRef.current === monitorSubscription) {
        monitorSubscriptionRef.current = null;
      }
      controller.abort();
      if (lifecycleControllerRef.current === controller) {
        lifecycleControllerRef.current = null;
      }
      refreshPromiseRef.current = null;
      olderPromiseRef.current = null;
      recoveryPromiseRef.current = null;
    };
  }, [enabled, follow, jobId, manualRefreshOnly]);

  const refresh = useCallback(() => {
    return synchronizeRef.current();
  }, []);

  const loadOlder = useCallback((): Promise<boolean> => {
    if (!enabled || !jobId) return Promise.resolve(false);
    if (olderPromiseRef.current) return olderPromiseRef.current;

    const generation = requestGenerationRef.current;
    const controller = lifecycleControllerRef.current;
    const cache = getJobLogMemoryCache(jobId);
    if (!controller || controller.signal.aborted) return Promise.resolve(false);

    const pendingRefresh = refreshPromiseRef.current;
    const readSection = async (sectionIndex: number) => {
      const response = await readSectionSingleFlight(
        jobId,
        sectionIndex,
        controller.signal,
      );
      if (
        controller.signal.aborted
        || requestGenerationRef.current !== generation
      ) throw new Error('job log request was superseded.');
      return response;
    };
    setState(current => ({
      ...current,
      olderError: null,
      isLoadingOlder: true,
    }));

    const requestPromise = Promise.resolve(pendingRefresh)
      .then(async () => {
        if (
          controller.signal.aborted
          || requestGenerationRef.current !== generation
        ) return false;

        if (!hasOlderJobLogSections(cache)) {
          setState(current => ({
            ...current,
            isLoadingOlder: false,
            hasOlder: false,
            olderError: null,
          }));
          return false;
        }

        const nextOlderSectionIndex = getNextOlderJobLogSectionIndex(cache);
        if (nextOlderSectionIndex === null) {
          setState(current => ({
            ...current,
            isLoadingOlder: false,
            hasOlder: false,
            olderError: null,
          }));
          return false;
        }

        const beforeSectionCount =
          readJobLogViewModel(cache)?.loadedSectionCount ?? 0;
        let publishedSectionCount = beforeSectionCount;
        const loadedWindow = await loadJobLogLineWindow(
          cache,
          nextOlderSectionIndex,
          readSection,
          () => {
            if (
              controller.signal.aborted
              || requestGenerationRef.current !== generation
            ) return;

            const data = readJobLogViewModel(cache);
            const nextSectionCount = data?.loadedSectionCount ?? 0;
            if (nextSectionCount <= publishedSectionCount) return;
            publishedSectionCount = nextSectionCount;
            setState(current => ({
              ...current,
              data,
              olderError: null,
              isLoadingOlder: true,
              hasOlder: hasOlderJobLogSections(cache),
              olderLoadVersion: current.olderLoadVersion + 1,
            }));
          },
        );
        if (!loadedWindow) {
          throw new Error('job log section indices changed while loading older logs.');
        }

        if (
          controller.signal.aborted
          || requestGenerationRef.current !== generation
        ) return false;

        const data = readJobLogViewModel(cache);
        const didLoadOlderSections =
          (data?.loadedSectionCount ?? 0) > beforeSectionCount;
        setState(current => ({
          ...current,
          data,
          olderError: null,
          isLoadingOlder: false,
          hasOlder: hasOlderJobLogSections(cache),
        }));
        return didLoadOlderSections;
      })
      .catch(error => {
        if (
          controller.signal.aborted
          || requestGenerationRef.current !== generation
        ) return false;

        setState(current => ({
          ...current,
          olderError: error,
          isLoadingOlder: false,
        }));
        return false;
      })
      .finally(() => {
        const isCurrentRequest = olderPromiseRef.current === requestPromise;
        if (isCurrentRequest) {
          olderPromiseRef.current = null;
        }
      });

    olderPromiseRef.current = requestPromise;
    return requestPromise;
  }, [
    enabled,
    jobId,
    readSectionSingleFlight,
  ]);

  const {
    targetJobId: stateTargetJobId,
    ...currentJobLogState
  } = state;
  const visibleState = stateTargetJobId === jobId
    ? currentJobLogState
    : {
        ...EMPTY_JOB_LOG_STATE,
        isLoading: !manualRefreshOnly && enabled && jobId !== null,
      };

  return {
    ...visibleState,
    isFollowing: enabled && follow && !manualRefreshOnly && jobId !== null,
    refresh,
    loadOlder,
  };
}
