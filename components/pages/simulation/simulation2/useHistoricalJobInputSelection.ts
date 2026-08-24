'use client';

import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import {
  getHistoricalJobInputFile,
  getHistoricalJobInputPayload,
  listHistoricalJobInputs,
  type HistoricalJobInputFile,
  type HistoricalJobInputPayload,
  type HistoricalJobInputSummary,
} from '@/lib/api/jobs';
import { normalizeApiError } from '@/lib/api/errors';

const PAGE_SIZE = 100;

interface HistoricalJobInputSelectionState {
  generation: number;
  jobs: HistoricalJobInputSummary[];
  selectedJobId: string | null;
  inputFile: HistoricalJobInputFile | null;
  total: number;
  page: number;
  isListLoading: boolean;
  isPreviewLoading: boolean;
  isImporting: boolean;
  listError: string | null;
  previewError: string | null;
  importError: string | null;
  unsupportedTemplateOptions: string[] | null;
}

interface HistoricalJobInputOpenOwner {
  open: boolean;
  generation: number;
}

interface HistoricalJobInputOperation {
  generation: number;
}

interface HistoricalJobInputSelectionOperation extends HistoricalJobInputOperation {
  jobId: string;
}

interface UseHistoricalJobInputSelectionOptions {
  open: boolean;
  onImport: (payload: HistoricalJobInputPayload) => void | Promise<void>;
}

interface HistoricalJobInputSelectionResult {
  jobs: HistoricalJobInputSummary[];
  selectedJobId: string | null;
  inputFile: HistoricalJobInputFile | null;
  total: number;
  page: number;
  isListLoading: boolean;
  isPreviewLoading: boolean;
  isImporting: boolean;
  listError: string | null;
  previewError: string | null;
  importError: string | null;
  unsupportedTemplateOptions: string[] | null;
  canImport: boolean;
  loadJobs: (nextPage: number, append: boolean) => Promise<void>;
  selectJob: (jobId: string) => void;
  importSelected: () => Promise<void>;
}

function createSelectionState(
  generation: number,
  isListLoading = false,
): HistoricalJobInputSelectionState {
  return {
    generation,
    jobs: [],
    selectedJobId: null,
    inputFile: null,
    total: 0,
    page: 1,
    isListLoading,
    isPreviewLoading: false,
    isImporting: false,
    listError: null,
    previewError: null,
    importError: null,
    unsupportedTemplateOptions: null,
  };
}

/** Owns one dialog-open generation of historical list, preview, and import state. */
export function useHistoricalJobInputSelection({
  open,
  onImport,
}: UseHistoricalJobInputSelectionOptions): HistoricalJobInputSelectionResult {
  const openOwnerRef = useRef<HistoricalJobInputOpenOwner>({
    open,
    generation: open ? 1 : 0,
  });

  const onImportRef = useRef(onImport);
  useLayoutEffect(() => {
    onImportRef.current = onImport;
  }, [onImport]);
  const listRequestRef = useRef<HistoricalJobInputOperation | null>(null);
  const previewRequestRef = useRef<HistoricalJobInputSelectionOperation | null>(null);
  const importOperationRef = useRef<HistoricalJobInputSelectionOperation | null>(null);
  const selectionRef = useRef<HistoricalJobInputSelectionOperation | null>(null);
  const [state, setState] = useState<HistoricalJobInputSelectionState>(() => (
    createSelectionState(openOwnerRef.current.generation, open)
  ));

  const loadJobsForGeneration = useCallback(async (
    nextPage: number,
    append: boolean,
    generation: number,
  ) => {
    if (
      !openOwnerRef.current.open
      || openOwnerRef.current.generation !== generation
    ) return;

    const operation = { generation };
    listRequestRef.current = operation;
    const isCurrentRequest = () => (
      openOwnerRef.current.open
      && openOwnerRef.current.generation === generation
      && listRequestRef.current === operation
    );

    setState(current => current.generation === generation ? {
      ...current,
      isListLoading: true,
      listError: null,
    } : current);

    try {
      const response = await listHistoricalJobInputs({
        page: nextPage,
        pageSize: PAGE_SIZE,
      });
      if (!isCurrentRequest()) return;

      setState(current => current.generation === generation ? {
        ...current,
        jobs: append ? [...current.jobs, ...response.items] : response.items,
        page: response.page,
        total: response.total,
      } : current);
    } catch (error) {
      if (!isCurrentRequest()) return;

      setState(current => current.generation === generation ? {
        ...current,
        listError: normalizeApiError(error).userMessage,
      } : current);
    } finally {
      if (!isCurrentRequest()) return;

      listRequestRef.current = null;
      setState(current => current.generation === generation ? {
        ...current,
        isListLoading: false,
      } : current);
    }
  }, []);

  const loadPreviewForGeneration = useCallback(async (
    jobId: string,
    generation: number,
  ) => {
    const operation = { generation, jobId };
    previewRequestRef.current = operation;
    const isCurrentRequest = () => (
      openOwnerRef.current.open
      && openOwnerRef.current.generation === generation
      && previewRequestRef.current === operation
      && selectionRef.current?.generation === generation
      && selectionRef.current.jobId === jobId
    );

    try {
      const response = await getHistoricalJobInputFile(jobId);
      if (!isCurrentRequest()) return;

      setState(current => current.generation === generation ? {
        ...current,
        inputFile: response,
      } : current);
    } catch (error) {
      if (!isCurrentRequest()) return;

      setState(current => current.generation === generation ? {
        ...current,
        previewError: normalizeApiError(error).userMessage,
      } : current);
    } finally {
      if (!isCurrentRequest()) return;

      previewRequestRef.current = null;
      setState(current => current.generation === generation ? {
        ...current,
        isPreviewLoading: false,
      } : current);
    }
  }, []);

  useLayoutEffect(() => {
    const previousOwner = openOwnerRef.current;
    const owner = previousOwner.open === open
      ? previousOwner
      : {
          open,
          generation: previousOwner.generation + 1,
        };
    openOwnerRef.current = owner;
    const generation = owner.generation;
    listRequestRef.current = null;
    previewRequestRef.current = null;
    importOperationRef.current = null;
    selectionRef.current = null;
    setState(createSelectionState(generation, open));

    if (open) {
      void loadJobsForGeneration(1, false, generation);
    }

    return () => {
      if (listRequestRef.current?.generation === generation) {
        listRequestRef.current = null;
      }
      if (previewRequestRef.current?.generation === generation) {
        previewRequestRef.current = null;
      }
      if (importOperationRef.current?.generation === generation) {
        importOperationRef.current = null;
      }
      if (selectionRef.current?.generation === generation) {
        selectionRef.current = null;
      }
    };
  }, [loadJobsForGeneration, open]);

  const loadJobs = useCallback((nextPage: number, append: boolean) => {
    const owner = openOwnerRef.current;
    if (!owner.open) return Promise.resolve();
    return loadJobsForGeneration(nextPage, append, owner.generation);
  }, [loadJobsForGeneration]);

  const selectJob = useCallback((jobId: string) => {
    const owner = openOwnerRef.current;
    if (!owner.open) return;
    if (
      selectionRef.current?.generation === owner.generation
      && selectionRef.current.jobId === jobId
    ) return;

    selectionRef.current = { generation: owner.generation, jobId };
    previewRequestRef.current = null;
    setState(current => current.generation === owner.generation ? {
      ...current,
      selectedJobId: jobId,
      inputFile: null,
      isPreviewLoading: true,
      previewError: null,
      importError: null,
      unsupportedTemplateOptions: null,
    } : current);
    void loadPreviewForGeneration(jobId, owner.generation);
  }, [loadPreviewForGeneration]);

  const importSelected = useCallback(async () => {
    const owner = openOwnerRef.current;
    const selection = selectionRef.current;
    if (
      !owner.open
      || !selection
      || selection.generation !== owner.generation
      || importOperationRef.current?.generation === owner.generation
    ) return;

    const operation = {
      generation: owner.generation,
      jobId: selection.jobId,
    };
    importOperationRef.current = operation;
    const isCurrentOperation = () => (
      openOwnerRef.current.open
      && openOwnerRef.current.generation === operation.generation
      && importOperationRef.current === operation
      && selectionRef.current?.generation === operation.generation
      && selectionRef.current.jobId === operation.jobId
    );

    setState(current => current.generation === operation.generation ? {
      ...current,
      isImporting: true,
      importError: null,
      unsupportedTemplateOptions: null,
    } : current);

    try {
      const payload = await getHistoricalJobInputPayload(operation.jobId);
      if (!isCurrentOperation()) return;

      await onImportRef.current(payload);
    } catch (error) {
      if (!isCurrentOperation()) return;

      const normalized = normalizeApiError(error);
      const supportedInputTemplates = normalized.details?.supportedInputTemplates;
      setState(current => current.generation === operation.generation ? {
        ...current,
        importError: normalized.userMessage,
        unsupportedTemplateOptions: normalized.code === 'HISTORICAL_INPUT_TEMPLATE_UNSUPPORTED'
          ? Array.isArray(supportedInputTemplates)
            ? supportedInputTemplates.filter(
              (value): value is string => typeof value === 'string',
            )
            : []
          : null,
      } : current);
    } finally {
      const shouldPublishCompletion = isCurrentOperation();
      if (importOperationRef.current === operation) {
        importOperationRef.current = null;
      }
      if (shouldPublishCompletion) {
        setState(current => current.generation === operation.generation ? {
          ...current,
          isImporting: false,
        } : current);
      }
    }
  }, []);

  const committedOwner = openOwnerRef.current;
  const visibleState = open
    && committedOwner.open
    && state.generation === committedOwner.generation
    ? state
    : createSelectionState(committedOwner.generation, open);

  return {
    ...visibleState,
    canImport: visibleState.selectedJobId !== null && !visibleState.isImporting,
    loadJobs,
    selectJob,
    importSelected,
  };
}
