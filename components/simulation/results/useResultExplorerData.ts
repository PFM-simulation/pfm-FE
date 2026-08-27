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
