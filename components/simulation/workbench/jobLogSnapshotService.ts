import type { JobLogSectionResponse } from '@/lib/api/jobs';

import {
  cacheJobLogSection,
  cacheLatestJobLogSection,
  getCachedJobLogSectionLineCount,
  getLatestLoadedJobLogSectionIndex,
  hasCachedJobLogSection,
  JOB_LOG_PAGE_LINE_COUNT,
  markJobLogSnapshotEmpty,
  markJobLogSnapshotPending,
  markJobLogSnapshotReady,
  type JobLogMemoryCacheEntry,
} from './jobLogMemoryCache';

const JOB_LOG_MAX_SNAPSHOT_ATTEMPTS = 2;

export type ReadJobLogSection = (
  sectionIndex: number,
) => Promise<JobLogSectionResponse>;

type ReadJobLogSectionCount = () => Promise<number>;
type IsJobLogUnavailableError = (error: unknown) => boolean;

export interface JobLogSnapshotSyncResult {
  olderError: unknown | null;
}

/** Loads a contiguous older window while retaining every validated section. */
export async function loadJobLogLineWindow(
  cache: JobLogMemoryCacheEntry,
  startSectionIndex: number,
  readSection: ReadJobLogSection,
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
  readSection: ReadJobLogSection,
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

/**
 * Publishes a validated latest section independently from best-effort older
 * backfill so an auxiliary history failure cannot hide a successful log read.
 */
export async function synchronizeJobLogSnapshot(
  cache: JobLogMemoryCacheEntry,
  readSectionCount: ReadJobLogSectionCount,
  readSection: ReadJobLogSection,
  isUnavailableError: IsJobLogUnavailableError,
): Promise<JobLogSnapshotSyncResult> {
  markJobLogSnapshotPending(cache);

  for (
    let attempt = 0;
    attempt < JOB_LOG_MAX_SNAPSHOT_ATTEMPTS;
    attempt += 1
  ) {
    // A section rollover changes the count. Reading the count on both sides
    // prevents pairing a latest section with stale upper bounds.
    let countBeforeCurrent: number;
    try {
      countBeforeCurrent = await readSectionCount();
    } catch (error) {
      if (isUnavailableError(error)) {
        markJobLogSnapshotEmpty(cache);
        return { olderError: null };
      }
      throw error;
    }

    if (countBeforeCurrent === 0) {
      let confirmedEmptyCount: number;
      try {
        confirmedEmptyCount = await readSectionCount();
      } catch (error) {
        if (!isUnavailableError(error)) throw error;
        markJobLogSnapshotEmpty(cache);
        return { olderError: null };
      }
      if (confirmedEmptyCount !== 0) continue;
      markJobLogSnapshotEmpty(cache);
      return { olderError: null };
    }

    const currentSection = await readSection(countBeforeCurrent - 1);
    const countAfterCurrent = await readSectionCount();
    if (countBeforeCurrent !== countAfterCurrent) continue;

    const previousLatestSectionIndex = getLatestLoadedJobLogSectionIndex(cache);
    const cachedCurrent = cacheLatestJobLogSection(
      cache,
      currentSection,
      countAfterCurrent,
    );
    if (!cachedCurrent) continue;

    try {
      const retainedPreviousLatest = previousLatestSectionIndex !== null
        && hasCachedJobLogSection(cache, previousLatestSectionIndex);
      const loadedNewerGap = (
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
      if (!loadedWindow) continue;

      markJobLogSnapshotReady(cache);
      return { olderError: null };
    } catch (olderError) {
      // The latest snapshot is already validated and cached. Publish it (and
      // any contiguous history loaded before the failure) with a retryable
      // older-log error instead of failing the entire panel.
      markJobLogSnapshotReady(cache);
      return { olderError };
    }
  }

  throw new Error('job log section indices changed while synchronizing.');
}
