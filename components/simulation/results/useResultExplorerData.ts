'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

import {
  getResult,
  type ResultDetail,
  type ResultSummary,
} from '@/lib/api/results';
import {
  getHistoricalJobInputFile,
  type HistoricalJobInputFile,
  type JobReadRequestOptions,
} from '@/lib/api/jobs';

export interface ResultJobInputPreviewViewModel {
  jobId: string;
  jobTitle: string;
  jobDescription: string | null;
  filename: string;
  content: string;
  sizeBytes: number;
}

interface ResultJobInputPreviewHookOptions {
  jobId: string | null;
  requestJobInputFile?: (
    jobId: string,
    requestOptions?: JobReadRequestOptions,
  ) => Promise<HistoricalJobInputFile>;
}

function toResultJobInputPreviewViewModel(
  inputFile: HistoricalJobInputFile,
): ResultJobInputPreviewViewModel {
  return {
    jobId: inputFile.jobId,
    jobTitle: inputFile.title,
    jobDescription: inputFile.description,
    filename: inputFile.filename,
    content: inputFile.content,
    sizeBytes: inputFile.sizeBytes,
  };
}

/** Loads the immutable Lab solver input owned by the selected Result's Job. */
export function useResultJobInputPreview({
  jobId,
  requestJobInputFile = getHistoricalJobInputFile,
}: ResultJobInputPreviewHookOptions) {
  const [inputFileState, setInputFileState] = useState<{
    jobId: string;
    inputFile: ResultJobInputPreviewViewModel;
  } | null>(null);
  const [loadingJobId, setLoadingJobId] = useState<string | null>(null);
  const [errorState, setErrorState] = useState<{
    jobId: string;
    error: unknown;
  } | null>(null);
  const [retrySequence, setRetrySequence] = useState(0);
  const requestGenerationRef = useRef(0);

  useEffect(() => {
    const requestGeneration = requestGenerationRef.current + 1;
    requestGenerationRef.current = requestGeneration;
    setErrorState(null);

    if (!jobId) {
      setInputFileState(null);
      setLoadingJobId(null);
      return undefined;
    }

    const controller = new AbortController();
    setInputFileState(current => current?.jobId === jobId ? current : null);
    setLoadingJobId(jobId);

    void requestJobInputFile(jobId, { signal: controller.signal })
      .then(inputFile => {
        if (
          controller.signal.aborted
          || requestGenerationRef.current !== requestGeneration
        ) return;
        if (inputFile.jobId !== jobId) {
          setErrorState({
            jobId,
            error: new Error('Historical Job input response did not match the requested Job.'),
          });
          return;
        }

        setInputFileState({
          jobId,
          inputFile: toResultJobInputPreviewViewModel(inputFile),
        });
      })
      .catch(error => {
        if (
          controller.signal.aborted
          || requestGenerationRef.current !== requestGeneration
        ) return;
        setErrorState({ jobId, error });
      })
      .finally(() => {
        if (
          !controller.signal.aborted
          && requestGenerationRef.current === requestGeneration
        ) {
          setLoadingJobId(null);
        }
      });

    return () => {
      requestGenerationRef.current += 1;
      controller.abort();
    };
  }, [jobId, requestJobInputFile, retrySequence]);

  const retry = useCallback(() => {
    setRetrySequence(sequence => sequence + 1);
  }, []);

  return {
    inputFile: inputFileState?.jobId === jobId ? inputFileState.inputFile : null,
    isLoading: loadingJobId === jobId,
    error: errorState?.jobId === jobId ? errorState.error : null,
    retry,
  };
}

function getSummaryArray(
  summary: ResultDetail['summary'],
  key: 'fields' | 'fieldSummaries',
) {
  const value = summary[key];
  return Array.isArray(value) ? value : [];
}

export function getResultFieldNames(detail: ResultDetail | null) {
  if (!detail) return [];
  const names = new Set<string>();
  getSummaryArray(detail.summary, 'fields').forEach((field) => {
    if (typeof field === 'string' && field.trim()) names.add(field.trim());
  });
  getSummaryArray(detail.summary, 'fieldSummaries').forEach((item) => {
    if (item && typeof item === 'object' && 'fieldName' in item && typeof item.fieldName === 'string') {
      names.add(item.fieldName);
    }
  });
  return Array.from(names);
}

function pickResultField(fields: string[], currentSelectedField: string | null) {
  if (fields.length === 0) return currentSelectedField;
  if (currentSelectedField && fields.includes(currentSelectedField)) return currentSelectedField;
  return fields.includes('phase') ? 'phase' : fields[0];
}

interface ResultDetailHookOptions {
  resultId: string | null;
  initialDetail?: ResultDetail | null;
  requestResultDetail?: (resultId: string) => Promise<ResultDetail>;
  selectedField: string | null;
  setPreferredField: (field: string | null) => void;
}

export function useResultDetail({
  resultId,
  initialDetail = null,
  requestResultDetail = getResult,
  selectedField,
  setPreferredField,
}: ResultDetailHookOptions) {
  const [detail, setDetail] = useState<ResultDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailErrorState, setDetailErrorState] = useState<{
    resultId: string;
    error: unknown;
  } | null>(null);
  const detailRequestSeqRef = useRef(0);
  const detailRequestRef = useRef<{
    resultId: string;
    request: ReturnType<typeof getResult>;
  } | null>(null);
  const selectedFieldRef = useRef(selectedField);

  useEffect(() => {
    selectedFieldRef.current = selectedField;
  }, [selectedField]);

  const loadResultDetail = useCallback(async (
    mode: 'initial' | 'refresh',
    requestSeq = ++detailRequestSeqRef.current,
  ) => {
    if (!resultId) {
      if (requestSeq === detailRequestSeqRef.current) {
        setDetail(null);
        setDetailErrorState(null);
        setDetailLoading(false);
        setPreferredField(null);
      }
      return;
    }

    if (mode === 'initial') {
      setDetail(null);
    }
    setDetailLoading(true);
    setDetailErrorState(null);
    try {
      let inFlight = detailRequestRef.current;
      if (!inFlight || inFlight.resultId !== resultId) {
        const request = requestResultDetail(resultId);
        inFlight = { resultId, request };
        detailRequestRef.current = inFlight;
        const clearRequest = () => {
          if (detailRequestRef.current?.request === request) {
            detailRequestRef.current = null;
          }
        };
        void request.then(clearRequest, clearRequest);
      }

      const data = await inFlight.request;
      if (requestSeq !== detailRequestSeqRef.current) return;

      setDetail(data);
      const fields = getResultFieldNames(data);
      const nextField = pickResultField(fields, selectedFieldRef.current);
      if (nextField !== selectedFieldRef.current) {
        selectedFieldRef.current = nextField;
        setPreferredField(nextField);
      }
    } catch (err) {
      if (requestSeq === detailRequestSeqRef.current) {
        setDetailErrorState({ resultId, error: err });
      }
    } finally {
      if (requestSeq === detailRequestSeqRef.current) {
        setDetailLoading(false);
      }
    }
  }, [requestResultDetail, resultId, setPreferredField]);

  const loadDetail = useCallback(() => {
    void loadResultDetail('refresh');
  }, [loadResultDetail]);

  useEffect(() => {
    const requestSeq = ++detailRequestSeqRef.current;
    setDetailErrorState(null);
    if (!resultId) {
      setDetail(null);
      setPreferredField(null);
      setDetailLoading(false);
      return;
    }

    if (initialDetail?.resultId === resultId) {
      setDetail(initialDetail);
      setDetailLoading(false);
      const fields = getResultFieldNames(initialDetail);
      const nextField = pickResultField(fields, selectedFieldRef.current);
      if (nextField !== selectedFieldRef.current) {
        selectedFieldRef.current = nextField;
        setPreferredField(nextField);
      }
      return;
    }

    setDetail(null);
    void loadResultDetail('initial', requestSeq);
    return () => {
      detailRequestSeqRef.current += 1;
    };
  }, [initialDetail, loadResultDetail, resultId, setPreferredField]);

  const visibleDetail = detail?.resultId === resultId ? detail : null;
  const detailError = detailErrorState?.resultId === resultId
    ? detailErrorState.error
    : null;

  return {
    detail: visibleDetail,
    detailLoading,
    detailError,
    loadDetail,
  };
}

export function makeResultSummary(
  resultId: string,
  detail: ResultDetail | null,
  initialResult?: ResultSummary | null,
): ResultSummary | null {
  if (initialResult) return initialResult;
  if (!detail) return null;
  return {
    resultId,
    jobId: detail.jobId,
    status: detail.status,
    createdAt: detail.completedAt ?? '',
  };
}
