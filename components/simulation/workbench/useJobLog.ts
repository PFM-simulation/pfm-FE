'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import {
  getJobLogRecentLines,
  getJobLogSection,
  getJobLogSections,
  getJobLogUpdates,
  type JobLogEvent,
  type JobLogSectionResponse,
} from '@/lib/api/jobs';

interface UseJobLogOptions {
  jobId: string | null;
  enabled: boolean;
  pollingEnabled: boolean;
}

export interface JobLogViewModel {
  jobId: string;
  sectionId: string | null;
  section: number | null;
  log: string;
  totalLines: number;
  complete: boolean;
  revision: number;
  isRecentLines: boolean;
}

export interface JobLogState {
  data: JobLogViewModel | null;
  error: unknown | null;
  isLoading: boolean;
  isRefreshing: boolean;
}

const JOB_LOG_POLL_INTERVAL_MS = 2_000;
const INITIAL_JOB_LOG_STATE: JobLogState = {
  data: null,
  error: null,
  isLoading: false,
  isRefreshing: false,
};

type JobLogReadReason = 'initial' | 'poll' | 'manual';

interface JobLogReadSnapshot {
  data: JobLogViewModel;
  cursor: string | null;
  hasMore: boolean;
}

function toJobLogSectionViewModel(
  jobId: string,
  section: JobLogSectionResponse,
): JobLogViewModel {
  return {
    jobId,
    sectionId: section.section_id,
    section: section.section,
    log: section.log,
    totalLines: section.total_lines,
    complete: section.complete,
    revision: section.revision,
    isRecentLines: false,
  };
}

/** Applies Lab events in wire order without reconstructing append newlines. */
function applyJobLogEvents(
  jobId: string,
  initialData: JobLogViewModel | null,
  events: readonly JobLogEvent[],
): JobLogViewModel | null {
  return events.reduce<JobLogViewModel | null>((current, event) => {
    if (event.type === 'section') {
      return {
        jobId,
        sectionId: event.section_id,
        section: event.section as number,
        log: event.log as string,
        totalLines: event.total_lines as number,
        complete: event.complete as boolean,
        revision: event.revision,
        isRecentLines: false,
      };
    }

    if (!current || current.sectionId !== event.section_id) return current;

    if (event.type === 'append') {
      return {
        ...current,
        log: `${current.log}${event.content as string}`,
        totalLines: event.total_lines as number,
        complete: event.complete ?? current.complete,
        revision: event.revision,
      };
    }

    return {
      ...current,
      totalLines: event.total_lines ?? current.totalLines,
      complete: true,
      revision: event.revision,
    };
  }, initialData);
}

/** Owns one cancellable client-side section/cursor lifecycle for a Job log. */
export function useJobLog({
  jobId,
  enabled,
  pollingEnabled,
}: UseJobLogOptions) {
  const [state, setState] = useState<JobLogState>(INITIAL_JOB_LOG_STATE);
  const resourceGenerationRef = useRef(0);
  const requestControllerRef = useRef<AbortController | null>(null);
  const pollTimeoutRef = useRef<number | null>(null);
  const inFlightRequestRef = useRef<Promise<void> | null>(null);
  const dataRef = useRef<JobLogViewModel | null>(null);
  const cursorRef = useRef<string | null>(null);
  const pollingEnabledRef = useRef(pollingEnabled);
  pollingEnabledRef.current = pollingEnabled;
  const readJobLogRef = useRef<(reason: JobLogReadReason) => Promise<void>>(
    async () => undefined,
  );

  const clearPollTimeout = useCallback(() => {
    if (pollTimeoutRef.current === null) return;
    window.clearTimeout(pollTimeoutRef.current);
    pollTimeoutRef.current = null;
  }, []);

  const readJobLog = useCallback((reason: JobLogReadReason): Promise<void> => {
    if (!enabled || !jobId) return Promise.resolve();

    clearPollTimeout();
    const existingRequest = inFlightRequestRef.current;
    if (existingRequest) return existingRequest;

    const resourceGeneration = resourceGenerationRef.current;
    const requestController = new AbortController();
    const requestOptions = { signal: requestController.signal };
    requestControllerRef.current = requestController;
    let shouldScheduleNextPoll = false;

    setState(current => ({
      data: current.data,
      error: null,
      isLoading: current.data === null,
      isRefreshing: reason === 'manual' && current.data !== null,
    }));

    const bootstrapLatestSection = async (): Promise<JobLogReadSnapshot> => {
      const sections = await getJobLogSections(jobId, requestOptions);
      if (sections.total_sections === 0) {
        const recentLines = await getJobLogRecentLines(jobId, undefined, requestOptions);
        return {
          data: {
            jobId,
            sectionId: null,
            section: null,
            log: recentLines.log,
            totalLines: recentLines.total_lines,
            complete: false,
            revision: 0,
            isRecentLines: true,
          },
          cursor: null,
          hasMore: false,
        };
      }

      const section = await getJobLogSection(
        jobId,
        sections.total_sections - 1,
        requestOptions,
      );
      return {
        data: toJobLogSectionViewModel(jobId, section),
        cursor: section.cursor,
        hasMore: section.has_more,
      };
    };

    const readCursorBatches = async (
      initialData: JobLogViewModel,
      initialCursor: string,
    ): Promise<JobLogReadSnapshot | null> => {
      let data: JobLogViewModel | null = initialData;
      let cursor: string | null = initialCursor;
      let batchCount = 0;

      while (cursor) {
        const updates = await getJobLogUpdates(jobId, cursor, requestOptions);
        data = applyJobLogEvents(jobId, updates.reset ? null : data, updates.events);
        cursor = updates.next_cursor;
        batchCount += 1;

        if (!cursor || !data) return null;
        if (!updates.has_more) return { data, cursor, hasMore: false };
        if (batchCount % 8 === 0) await Promise.resolve();
      }

      return null;
    };

    const request = (async () => {
      try {
        let snapshot: JobLogReadSnapshot;
        const shouldBootstrap = reason !== 'poll' || cursorRef.current === null || dataRef.current === null;
        if (shouldBootstrap) {
          snapshot = await bootstrapLatestSection();
          if (snapshot.cursor && snapshot.hasMore) {
            snapshot = await readCursorBatches(snapshot.data, snapshot.cursor)
              ?? await bootstrapLatestSection();
          }
        } else {
          snapshot = await readCursorBatches(dataRef.current, cursorRef.current)
            ?? await bootstrapLatestSection();
        }

        if (
          requestController.signal.aborted
          || resourceGenerationRef.current !== resourceGeneration
        ) return;

        dataRef.current = snapshot.data;
        cursorRef.current = snapshot.cursor;
        setState({
          data: snapshot.data,
          error: null,
          isLoading: false,
          isRefreshing: false,
        });
        shouldScheduleNextPoll = pollingEnabledRef.current;
      } catch (error) {
        if (
          requestController.signal.aborted
          || resourceGenerationRef.current !== resourceGeneration
        ) return;

        setState(current => ({
          data: current.data,
          error,
          isLoading: false,
          isRefreshing: false,
        }));
      }
    })();

    inFlightRequestRef.current = request;
    const finalizeRequest = () => {
      if (requestControllerRef.current === requestController) {
        requestControllerRef.current = null;
      }
      if (inFlightRequestRef.current === request) {
        inFlightRequestRef.current = null;
      }
      if (
        shouldScheduleNextPoll
        && pollingEnabledRef.current
        && !requestController.signal.aborted
        && resourceGenerationRef.current === resourceGeneration
      ) {
        pollTimeoutRef.current = window.setTimeout(() => {
          pollTimeoutRef.current = null;
          void readJobLogRef.current('poll');
        }, JOB_LOG_POLL_INTERVAL_MS);
      }
    };
    void request.then(finalizeRequest, finalizeRequest);
    return request;
  }, [clearPollTimeout, enabled, jobId]);

  readJobLogRef.current = readJobLog;

  useEffect(() => {
    resourceGenerationRef.current += 1;
    clearPollTimeout();
    requestControllerRef.current?.abort();
    requestControllerRef.current = null;
    inFlightRequestRef.current = null;
    dataRef.current = null;
    cursorRef.current = null;
    setState(INITIAL_JOB_LOG_STATE);
    if (enabled && jobId) void readJobLogRef.current('initial');

    return () => {
      resourceGenerationRef.current += 1;
      clearPollTimeout();
      requestControllerRef.current?.abort();
      requestControllerRef.current = null;
      inFlightRequestRef.current = null;
      dataRef.current = null;
      cursorRef.current = null;
    };
  }, [clearPollTimeout, enabled, jobId]);

  useEffect(() => {
    if (!pollingEnabled) {
      clearPollTimeout();
      return;
    }
    if (!enabled || !jobId || pollTimeoutRef.current !== null) return;
    if (inFlightRequestRef.current) return;
    pollTimeoutRef.current = window.setTimeout(() => {
      pollTimeoutRef.current = null;
      void readJobLogRef.current('poll');
    }, JOB_LOG_POLL_INTERVAL_MS);
  }, [clearPollTimeout, enabled, jobId, pollingEnabled]);

  const refresh = useCallback(async () => {
    cursorRef.current = null;
    await readJobLogRef.current('manual');
  }, []);

  return { ...state, refresh };
}
