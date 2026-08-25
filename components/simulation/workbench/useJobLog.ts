'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import {
  getJobLogSection,
  getJobLogSectionCount,
  getJobLogUpdates,
  isJobLogUnavailableError,
  type JobLogSectionResponse,
  type JobLogUpdateResponse,
} from '@/lib/api/jobs';
import {
  appendLatestJobLogEvents,
  cacheJobLogSection,
  cacheLatestJobLogSection,
  getCachedJobLogSectionLineCount,
  getLatestJobLogCursor,
  getLatestLoadedJobLogSectionIndex,
  getJobLogMemoryCache,
  getNextOlderJobLogSectionIndex,
  hasCachedJobLogSection,
  hasOlderJobLogSections,
  JOB_LOG_PAGE_LINE_COUNT,
  markJobLogSnapshotEmpty,
  markJobLogSnapshotPending,
  markJobLogSnapshotReady,
  readJobLogViewModel,
  resetJobLogMemoryCache,
  type JobLogMemoryCacheEntry,
  type JobLogViewModel,
} from './jobLogMemoryCache';

interface UseJobLogOptions {
  jobId: string | null;
  enabled: boolean;
  follow: boolean;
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

const JOB_LOG_POLL_INTERVAL_MS = 3_000;
const JOB_LOG_MAX_CURSOR_BATCHES_PER_SYNC = 100;
const JOB_LOG_MAX_SNAPSHOT_ATTEMPTS = 2;

type ReadSection = (sectionIndex: number) => Promise<JobLogSectionResponse>;
type ReadSectionCount = () => Promise<number>;
type ReadUpdates = (cursor: string) => Promise<JobLogUpdateResponse>;
type JobLogReadReason = 'initial' | 'poll' | 'manual';
type JobLogCursorSyncResult = 'applied' | 'resync' | 'reset';

async function loadJobLogLineWindow(
  cache: JobLogMemoryCacheEntry,
  startSectionIndex: number,
  readSection: ReadSection,
): Promise<boolean> {
  let loadedLineCount = 0;
  let sectionIndex = startSectionIndex;

  while (
    sectionIndex >= 0
    && loadedLineCount < JOB_LOG_PAGE_LINE_COUNT
  ) {
    const cachedLineCount = getCachedJobLogSectionLineCount(cache, sectionIndex);
    if (cachedLineCount !== null) {
      loadedLineCount += cachedLineCount;
    } else {
      const snapshot = await readSection(sectionIndex);
      if (!cacheJobLogSection(cache, snapshot)) return false;
      loadedLineCount += snapshot.total_lines;
    }
    sectionIndex -= 1;
  }
  return true;
}

async function loadNewerJobLogSectionGap(
  cache: JobLogMemoryCacheEntry,
  previousLatestSectionIndex: number,
  latestSectionIndex: number,
  readSection: ReadSection,
): Promise<boolean> {
  for (
    let sectionIndex = previousLatestSectionIndex + 1;
    sectionIndex < latestSectionIndex;
    sectionIndex += 1
  ) {
    if (getCachedJobLogSectionLineCount(cache, sectionIndex) !== null) continue;
    const snapshot = await readSection(sectionIndex);
    if (!cacheJobLogSection(cache, snapshot)) return false;
  }
  return true;
}

async function readLatestJobLogSection(
  totalCompleteSections: number,
  readSection: ReadSection,
): Promise<JobLogSectionResponse> {
  if (totalCompleteSections === 0) return readSection(0);

  try {
    // A running Job may have one incomplete section after all completed ones.
    return await readSection(totalCompleteSections);
  } catch (error) {
    if (!isJobLogUnavailableError(error)) throw error;
    return readSection(totalCompleteSections - 1);
  }
}

async function synchronizeJobLogSnapshot(
  cache: JobLogMemoryCacheEntry,
  readSectionCount: ReadSectionCount,
  readSection: ReadSection,
): Promise<void> {
  markJobLogSnapshotPending(cache);

  for (
    let attempt = 0;
    attempt < JOB_LOG_MAX_SNAPSHOT_ATTEMPTS;
    attempt += 1
  ) {
    // A section rollover changes the complete count. Reading the count on both
    // sides prevents pairing a latest section with stale upper bounds.
    let countBeforeCurrent: number;
    try {
      countBeforeCurrent = await readSectionCount();
    } catch (error) {
      if (isJobLogUnavailableError(error)) {
        markJobLogSnapshotEmpty(cache);
        return;
      }
      throw error;
    }

    let currentSection: JobLogSectionResponse;
    try {
      currentSection = await readLatestJobLogSection(
        countBeforeCurrent,
        readSection,
      );
    } catch (error) {
      if (countBeforeCurrent !== 0 || !isJobLogUnavailableError(error)) throw error;

      const confirmedEmptyCount = await readSectionCount();
      if (confirmedEmptyCount !== 0) continue;
      markJobLogSnapshotEmpty(cache);
      return;
    }
    const countAfterCurrent = await readSectionCount();
    if (countBeforeCurrent !== countAfterCurrent) continue;

    const previousLatestSectionIndex = getLatestLoadedJobLogSectionIndex(cache);
    const cachedCurrent = cacheLatestJobLogSection(
      cache,
      currentSection,
      countAfterCurrent,
    );
    const retainedPreviousLatest = previousLatestSectionIndex !== null
      && hasCachedJobLogSection(cache, previousLatestSectionIndex);
    const loadedNewerGap = cachedCurrent && (
      !retainedPreviousLatest
      || previousLatestSectionIndex >= currentSection.section
      || await loadNewerJobLogSectionGap(
        cache,
        previousLatestSectionIndex,
        currentSection.section,
        readSection,
      )
    );
    const loadedWindow = loadedNewerGap && await loadJobLogLineWindow(
      cache,
      currentSection.section,
      readSection,
    );
    if (loadedWindow) {
      markJobLogSnapshotReady(cache);
      return;
    }
  }

  throw new Error('job log section indices changed while synchronizing.');
}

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

/**
 * Owns section bootstrap, cursor append updates, tab-memory cache and
 * completion-based polling. External DTOs never cross the view-model boundary.
 */
export function useJobLog({
  jobId,
  enabled,
  follow,
}: UseJobLogOptions) {
  const [state, setState] = useState<JobLogInternalState>(INITIAL_JOB_LOG_STATE);
  const requestGenerationRef = useRef(0);
  const lifecycleControllerRef = useRef<AbortController | null>(null);
  const refreshPromiseRef = useRef<Promise<void> | null>(null);
  const olderPromiseRef = useRef<Promise<boolean> | null>(null);
  const sectionRequestPromisesRef = useRef<
    Map<number, Promise<JobLogSectionResponse>>
  >(new Map());
  const pollingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const synchronizeRef = useRef<
    (reason?: JobLogReadReason) => Promise<void>
  >(() => Promise.resolve());

  const clearPollingTimer = useCallback(() => {
    if (pollingTimerRef.current === null) return;
    clearTimeout(pollingTimerRef.current);
    pollingTimerRef.current = null;
  }, []);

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

  const synchronize = useCallback((
    reason: JobLogReadReason = 'manual',
  ): Promise<void> => {
    if (!enabled || !jobId) return Promise.resolve();
    if (olderPromiseRef.current) {
      return olderPromiseRef.current.then(() => synchronizeRef.current(reason));
    }
    if (refreshPromiseRef.current) return refreshPromiseRef.current;
    clearPollingTimer();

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
    const readUpdates = async (cursor: string) => {
      const response = await getJobLogUpdates(
        jobId,
        cursor,
        { signal: controller.signal },
      );
      ensureCurrentRequest();
      return response;
    };
    setState(current => ({
      ...current,
      error: null,
      isLoading: current.data === null,
      isRefreshing: current.data !== null,
    }));

    const requestPromise = (async () => {
      let cursorSyncResult: JobLogCursorSyncResult = 'resync';
      const currentCursor = reason === 'poll'
        ? getLatestJobLogCursor(cache)
        : null;

      if (currentCursor) {
        try {
          cursorSyncResult = await synchronizeJobLogCursor(
            cache,
            currentCursor,
            readUpdates,
          );
        } catch (cursorError) {
          if (controller.signal.aborted) throw cursorError;
          // Invalid/expired cursors and malformed update batches recover from
          // the strict snapshot path in the same completion-based poll.
          cursorSyncResult = 'resync';
        }
      }

      if (cursorSyncResult === 'reset') {
        resetJobLogMemoryCache(cache);
        setState(current => ({
          ...current,
          data: null,
          isLoading: true,
          isRefreshing: false,
        }));
      }
      if (cursorSyncResult !== 'applied') {
        await synchronizeJobLogSnapshot(
          cache,
          readSectionCount,
          readSection,
        );
      }

      if (
        controller.signal.aborted
        || requestGenerationRef.current !== generation
      ) return;

      setState(current => ({
        ...current,
        data: readJobLogViewModel(cache),
        error: null,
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

        if (
          controller.signal.aborted
          || requestGenerationRef.current !== generation
          || !enabled
          || !follow
          || olderPromiseRef.current !== null
        ) return;

        clearPollingTimer();
        pollingTimerRef.current = setTimeout(() => {
          pollingTimerRef.current = null;
          if (requestGenerationRef.current !== generation) return;
          void synchronizeRef.current('poll');
        }, JOB_LOG_POLL_INTERVAL_MS);
      });

    refreshPromiseRef.current = requestPromise;
    return requestPromise;
  }, [
    clearPollingTimer,
    enabled,
    follow,
    jobId,
    readSectionSingleFlight,
  ]);

  useEffect(() => {
    synchronizeRef.current = synchronize;
  }, [synchronize]);

  useEffect(() => {
    requestGenerationRef.current += 1;
    const generation = requestGenerationRef.current;
    clearPollingTimer();
    lifecycleControllerRef.current?.abort();
    refreshPromiseRef.current = null;
    olderPromiseRef.current = null;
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
    setState({
      targetJobId: jobId,
      data: cachedData,
      error: null,
      olderError: null,
      isLoading: cachedData === null,
      isRefreshing: cachedData !== null,
      isLoadingOlder: false,
      hasOlder: hasOlderJobLogSections(cache),
      olderLoadVersion: 0,
    });
    void synchronizeRef.current('initial');

    return () => {
      if (requestGenerationRef.current === generation) {
        requestGenerationRef.current += 1;
      }
      clearPollingTimer();
      controller.abort();
      if (lifecycleControllerRef.current === controller) {
        lifecycleControllerRef.current = null;
      }
      refreshPromiseRef.current = null;
      olderPromiseRef.current = null;
    };
  }, [clearPollingTimer, enabled, follow, jobId]);

  const refresh = useCallback(() => {
    clearPollingTimer();
    return synchronizeRef.current('manual');
  }, [clearPollingTimer]);

  const loadOlder = useCallback((): Promise<boolean> => {
    if (!enabled || !jobId) return Promise.resolve(false);
    if (olderPromiseRef.current) return olderPromiseRef.current;

    const generation = requestGenerationRef.current;
    const controller = lifecycleControllerRef.current;
    const cache = getJobLogMemoryCache(jobId);
    if (!controller || controller.signal.aborted) return Promise.resolve(false);

    clearPollingTimer();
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

        clearPollingTimer();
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
        const loadedWindow = await loadJobLogLineWindow(
          cache,
          nextOlderSectionIndex,
          readSection,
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
          olderLoadVersion: current.olderLoadVersion
            + (didLoadOlderSections ? 1 : 0),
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

        if (
          !isCurrentRequest
          || controller.signal.aborted
          || requestGenerationRef.current !== generation
          || !enabled
          || !follow
        ) return;

        clearPollingTimer();
        pollingTimerRef.current = setTimeout(() => {
          pollingTimerRef.current = null;
          if (requestGenerationRef.current !== generation) return;
          void synchronizeRef.current('poll');
        }, JOB_LOG_POLL_INTERVAL_MS);
      });

    olderPromiseRef.current = requestPromise;
    return requestPromise;
  }, [
    clearPollingTimer,
    enabled,
    follow,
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
        isLoading: enabled && jobId !== null,
      };

  return {
    ...visibleState,
    isFollowing: enabled && follow && jobId !== null,
    refresh,
    loadOlder,
  };
}
