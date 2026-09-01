import type {
  JobLogAppendEvent,
  JobLogSectionResponse,
} from '@/lib/api/jobs';

export const JOB_LOG_PAGE_LINE_COUNT = 50;
export const JOB_LOG_SECTION_SEPARATOR = '--------------------------------';

interface CachedJobLogSection {
  sectionId: string;
  log: string;
  totalLines: number;
  complete: boolean;
  revision: number;
  cursor: string | null;
  hasMore: boolean;
}

export interface JobLogMemoryCacheEntry {
  jobId: string;
  sectionsById: Map<string, CachedJobLogSection>;
  sectionIdsByIndex: Map<number, string>;
  totalSections: number | null;
  latestSectionIndex: number | null;
  isSnapshotReady: boolean;
}

export interface JobLogViewModel {
  jobId: string;
  log: string;
  totalLines: number;
  loadedSectionCount: number;
}

const cacheByJobId = new Map<string, JobLogMemoryCacheEntry>();

function toCachedSection(snapshot: JobLogSectionResponse): CachedJobLogSection {
  return {
    sectionId: snapshot.section_id,
    log: snapshot.log,
    totalLines: snapshot.total_lines,
    complete: snapshot.complete,
    revision: snapshot.revision,
    cursor: snapshot.cursor,
    hasMore: snapshot.has_more,
  };
}

function getCachedSection(
  entry: JobLogMemoryCacheEntry,
  sectionIndex: number,
): CachedJobLogSection | null {
  const sectionId = entry.sectionIdsByIndex.get(sectionIndex);
  if (!sectionId) return null;
  return entry.sectionsById.get(sectionId) ?? null;
}

function cacheSectionAtStableIndex(
  entry: JobLogMemoryCacheEntry,
  snapshot: JobLogSectionResponse,
): boolean {
  const sectionIndex = snapshot.section;
  const mappedSectionId = entry.sectionIdsByIndex.get(sectionIndex);
  if (mappedSectionId && mappedSectionId !== snapshot.section_id) return false;

  for (const [knownIndex, sectionId] of entry.sectionIdsByIndex) {
    if (sectionId === snapshot.section_id && knownIndex !== sectionIndex) return false;
  }

  const cachedSection = entry.sectionsById.get(snapshot.section_id);
  if (!cachedSection || snapshot.revision >= cachedSection.revision) {
    entry.sectionsById.set(snapshot.section_id, toCachedSection(snapshot));
  }
  entry.sectionIdsByIndex.set(sectionIndex, snapshot.section_id);
  return true;
}

function clearCachedSections(entry: JobLogMemoryCacheEntry): void {
  entry.sectionsById.clear();
  entry.sectionIdsByIndex.clear();
  entry.latestSectionIndex = null;
}

/** Keeps fetched oldest-to-newest section indices in browser-tab memory. */
export function getJobLogMemoryCache(jobId: string): JobLogMemoryCacheEntry {
  const cached = cacheByJobId.get(jobId);
  if (cached) return cached;

  const created: JobLogMemoryCacheEntry = {
    jobId,
    sectionsById: new Map(),
    sectionIdsByIndex: new Map(),
    totalSections: null,
    latestSectionIndex: null,
    isSnapshotReady: false,
  };
  cacheByJobId.set(jobId, created);
  return created;
}

/** Stores the greatest, newest section index from a count-stable snapshot. */
export function cacheLatestJobLogSection(
  entry: JobLogMemoryCacheEntry,
  snapshot: JobLogSectionResponse,
  totalSections: number,
  publishLatest = true,
): boolean {
  if (totalSections === 0 || snapshot.section !== totalSections - 1) return false;

  const previousTotalSections = entry.totalSections;
  const mappedLatestSectionId = entry.sectionIdsByIndex.get(snapshot.section);
  if (
    (
      previousTotalSections !== null
      && totalSections < previousTotalSections
    )
    || (
      mappedLatestSectionId !== undefined
      && mappedLatestSectionId !== snapshot.section_id
    )
  ) {
    clearCachedSections(entry);
  }

  entry.totalSections = totalSections;
  const cached = cacheSectionAtStableIndex(entry, snapshot);
  if (cached && publishLatest) entry.latestSectionIndex = snapshot.section;
  return cached;
}

export function cacheJobLogSection(
  entry: JobLogMemoryCacheEntry,
  snapshot: JobLogSectionResponse,
): boolean {
  return cacheSectionAtStableIndex(entry, snapshot);
}

/** Applies an authoritative monitor snapshot without accepting index/revision gaps. */
export function applyLatestJobLogSectionSnapshot(
  entry: JobLogMemoryCacheEntry,
  snapshot: JobLogSectionResponse,
): boolean {
  const previousLatestSectionIndex = entry.latestSectionIndex;

  if (previousLatestSectionIndex === null) {
    if (
      entry.sectionsById.size > 0
      || entry.sectionIdsByIndex.size > 0
      || (entry.totalSections !== null && entry.totalSections !== 0)
    ) return false;
  } else {
    if (entry.totalSections !== previousLatestSectionIndex + 1) return false;
    if (
      snapshot.section !== previousLatestSectionIndex
      && snapshot.section !== previousLatestSectionIndex + 1
    ) return false;

    if (snapshot.section === previousLatestSectionIndex + 1) {
      const previousSection = getCachedSection(entry, previousLatestSectionIndex);
      if (!previousSection?.complete) return false;
    }

    if (snapshot.section === previousLatestSectionIndex) {
      const currentSection = getCachedSection(entry, previousLatestSectionIndex);
      if (
        !currentSection
        || currentSection.sectionId !== snapshot.section_id
        || snapshot.revision < currentSection.revision
        || snapshot.total_lines < currentSection.totalLines
        || (currentSection.complete && !snapshot.complete)
      ) return false;

      if (
        snapshot.revision === currentSection.revision
        && (
          snapshot.log !== currentSection.log
          || snapshot.total_lines !== currentSection.totalLines
          || snapshot.complete !== currentSection.complete
        )
      ) return false;
    }
  }

  const totalSections = snapshot.section + 1;
  if (!cacheLatestJobLogSection(entry, snapshot, totalSections)) return false;
  markJobLogSnapshotReady(entry);
  return readJobLogViewModel(entry) !== null;
}

/** Clears an invalidated upstream log snapshot while retaining the Job key. */
export function resetJobLogMemoryCache(entry: JobLogMemoryCacheEntry): void {
  clearCachedSections(entry);
  entry.totalSections = null;
  entry.isSnapshotReady = false;
}

export function markJobLogSnapshotPending(
  entry: JobLogMemoryCacheEntry,
): void {
  entry.isSnapshotReady = false;
}

export function markJobLogSnapshotReady(
  entry: JobLogMemoryCacheEntry,
): void {
  entry.isSnapshotReady = true;
}

/** Publishes a confirmed no-log snapshot without inventing an upstream section. */
export function markJobLogSnapshotEmpty(
  entry: JobLogMemoryCacheEntry,
): void {
  clearCachedSections(entry);
  entry.totalSections = 0;
  entry.isSnapshotReady = true;
}

export function getLatestJobLogCursor(
  entry: JobLogMemoryCacheEntry,
): string | null {
  if (!entry.isSnapshotReady || entry.latestSectionIndex === null) return null;
  if (
    entry.totalSections === null
    || entry.latestSectionIndex !== entry.totalSections - 1
  ) return null;
  return getCachedSection(entry, entry.latestSectionIndex)?.cursor ?? null;
}

/** Applies append events only to the greatest, newest cached section. */
export function appendLatestJobLogEvents(
  entry: JobLogMemoryCacheEntry,
  events: JobLogAppendEvent[],
  nextCursor: string | null,
  hasMore: boolean,
): boolean {
  if (!entry.isSnapshotReady || entry.latestSectionIndex === null) return false;
  const latestSection = getCachedSection(entry, entry.latestSectionIndex);
  if (!latestSection) return false;

  let nextLog = latestSection.log;
  let nextTotalLines = latestSection.totalLines;
  let nextComplete = latestSection.complete;
  let nextRevision = latestSection.revision;

  for (const event of events) {
    if (
      event.section_id !== latestSection.sectionId
      || event.revision <= nextRevision
      || event.total_lines < nextTotalLines
      || (nextComplete && !event.complete)
    ) return false;

    // `content` includes any required leading newline by contract.
    nextLog += event.content;
    nextTotalLines = event.total_lines;
    nextComplete = event.complete;
    nextRevision = event.revision;
  }

  entry.sectionsById.set(latestSection.sectionId, {
    ...latestSection,
    log: nextLog,
    totalLines: nextTotalLines,
    complete: nextComplete,
    revision: nextRevision,
    cursor: nextCursor,
    hasMore,
  });
  return true;
}

export function getCachedJobLogSectionLineCount(
  entry: JobLogMemoryCacheEntry,
  sectionIndex: number,
): number | null {
  return getCachedSection(entry, sectionIndex)?.totalLines ?? null;
}

export function hasCachedJobLogSection(
  entry: JobLogMemoryCacheEntry,
  sectionIndex: number,
): boolean {
  return getCachedSection(entry, sectionIndex) !== null;
}

/** Advances the newest UI-visible section only after its stable index is cached. */
export function publishLatestJobLogSection(
  entry: JobLogMemoryCacheEntry,
  sectionIndex: number,
): boolean {
  if (!hasCachedJobLogSection(entry, sectionIndex)) return false;
  entry.latestSectionIndex = sectionIndex;
  return true;
}

export function getLatestLoadedJobLogSectionIndex(
  entry: JobLogMemoryCacheEntry,
): number | null {
  return entry.latestSectionIndex;
}

export function getOldestLoadedJobLogSectionIndex(
  entry: JobLogMemoryCacheEntry,
): number | null {
  const latestSectionIndex = entry.latestSectionIndex;
  if (latestSectionIndex === null || !entry.sectionIdsByIndex.has(latestSectionIndex)) {
    return null;
  }

  let oldestSectionIndex = latestSectionIndex;
  while (entry.sectionIdsByIndex.has(oldestSectionIndex - 1)) {
    oldestSectionIndex -= 1;
  }
  return oldestSectionIndex;
}

export function getNextOlderJobLogSectionIndex(
  entry: JobLogMemoryCacheEntry,
): number | null {
  const oldestSectionIndex = getOldestLoadedJobLogSectionIndex(entry);
  if (oldestSectionIndex === null || oldestSectionIndex === 0) return null;
  return oldestSectionIndex - 1;
}

export function hasOlderJobLogSections(entry: JobLogMemoryCacheEntry): boolean {
  return getNextOlderJobLogSectionIndex(entry) !== null;
}

export function readJobLogViewModel(
  entry: JobLogMemoryCacheEntry,
): JobLogViewModel | null {
  if (!entry.isSnapshotReady) return null;
  const latestSectionIndex = entry.latestSectionIndex;
  if (latestSectionIndex === null) {
    return entry.totalSections === 0
      ? {
          jobId: entry.jobId,
          log: '',
          totalLines: 0,
          loadedSectionCount: 0,
        }
      : null;
  }

  const oldestSectionIndex = getOldestLoadedJobLogSectionIndex(entry);
  if (oldestSectionIndex === null) return null;

  const sections: CachedJobLogSection[] = [];
  for (
    let sectionIndex = oldestSectionIndex;
    sectionIndex <= latestSectionIndex;
    sectionIndex += 1
  ) {
    const section = getCachedSection(entry, sectionIndex);
    if (!section) return null;
    sections.push(section);
  }

  return {
    jobId: entry.jobId,
    log: sections
      .map(section => section.log)
      .join(`\n${JOB_LOG_SECTION_SEPARATOR}\n`),
    totalLines: sections.reduce((total, section) => total + section.totalLines, 0),
    loadedSectionCount: sections.length,
  };
}
