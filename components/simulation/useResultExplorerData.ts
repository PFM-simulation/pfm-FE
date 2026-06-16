'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';

import {
  downloadResultFile,
  getResult,
  listResultFieldFiles,
  listResultFields,
  type ResultDetail,
  type ResultFieldFilesResponse,
  type ResultFieldsResponse,
  type ResultSummary,
} from '@/lib/api/results';

export interface FieldFileFilters {
  page: string;
  size: string;
  timestep: string;
  fromTimestep: string;
  toTimestep: string;
}

export const DEFAULT_FIELD_FILE_FILTERS: FieldFileFilters = {
  page: '1',
  size: '100',
  timestep: '',
  fromTimestep: '',
  toTimestep: '',
};

export function getSummaryArray(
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

function parseOptionalInteger(value: string, label: string, min: number) {
  const trimmed = value.trim();
  if (!trimmed) return { value: undefined };
  const parsed = Number(trimmed);
  if (!Number.isInteger(parsed) || parsed < min) {
    return { error: `${label} 값은 ${min} 이상의 정수여야 합니다.` };
  }
  return { value: parsed };
}

function buildFieldFileParams(filters: FieldFileFilters) {
  const page = parseOptionalInteger(filters.page, 'page', 1);
  if (page.error) return { error: page.error };
  const size = parseOptionalInteger(filters.size, 'size', 1);
  if (size.error) return { error: size.error };
  if (size.value !== undefined && size.value > 100) {
    return { error: 'size 값은 100 이하로 입력하세요.' };
  }
  const timestep = parseOptionalInteger(filters.timestep, 'timestep', 0);
  if (timestep.error) return { error: timestep.error };
  const fromTimestep = parseOptionalInteger(filters.fromTimestep, 'fromTimestep', 0);
  if (fromTimestep.error) return { error: fromTimestep.error };
  const toTimestep = parseOptionalInteger(filters.toTimestep, 'toTimestep', 0);
  if (toTimestep.error) return { error: toTimestep.error };

  if (timestep.value !== undefined) {
    return {
      params: {
        page: page.value,
        size: size.value,
        timestep: timestep.value,
        refresh: false,
      },
    };
  }

  if (
    fromTimestep.value !== undefined
    && toTimestep.value !== undefined
    && fromTimestep.value > toTimestep.value
  ) {
    return { error: 'fromTimestep은 toTimestep보다 클 수 없습니다.' };
  }

  return {
    params: {
      page: page.value,
      size: size.value,
      fromTimestep: fromTimestep.value,
      toTimestep: toTimestep.value,
      refresh: false,
    },
  };
}

function saveBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

interface ResultDetailHookOptions {
  resultId: string | null;
  selectedField: string | null;
  setPreferredField: (field: string | null) => void;
}

export function useResultDetail({
  resultId,
  selectedField,
  setPreferredField,
}: ResultDetailHookOptions) {
  const [detail, setDetail] = useState<ResultDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<unknown | null>(null);
  const detailRequestSeqRef = useRef(0);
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
        setDetailError(null);
        setDetailLoading(false);
        setPreferredField(null);
      }
      return;
    }

    if (mode === 'initial') {
      setDetail(null);
    }
    setDetailLoading(true);
    setDetailError(null);
    try {
      const data = await getResult(resultId);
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
        setDetailError(err);
      }
    } finally {
      if (requestSeq === detailRequestSeqRef.current) {
        setDetailLoading(false);
      }
    }
  }, [resultId, setPreferredField]);

  const loadDetail = useCallback(() => {
    void loadResultDetail('refresh');
  }, [loadResultDetail]);

  useEffect(() => {
    const requestSeq = ++detailRequestSeqRef.current;
    setDetail(null);
    setDetailError(null);
    if (!resultId) {
      setPreferredField(null);
      setDetailLoading(false);
      return;
    }

    void loadResultDetail('initial', requestSeq);
    return () => {
      detailRequestSeqRef.current += 1;
    };
  }, [loadResultDetail, resultId, setPreferredField]);

  return {
    detail,
    detailLoading,
    detailError,
    loadDetail,
  };
}

interface ResultFieldCatalogHookOptions {
  resultId: string | null;
  selectedField: string | null;
  setPreferredField: (field: string | null) => void;
}

export function useResultFieldCatalog({
  resultId,
  selectedField,
  setPreferredField,
}: ResultFieldCatalogHookOptions) {
  const [fieldCatalog, setFieldCatalog] = useState<ResultFieldsResponse | null>(null);
  const [fieldCatalogLoading, setFieldCatalogLoading] = useState(false);
  const [fieldCatalogError, setFieldCatalogError] = useState<unknown | null>(null);
  const requestSeqRef = useRef(0);

  useEffect(() => {
    requestSeqRef.current += 1;
    setFieldCatalog(null);
    setFieldCatalogError(null);
    setFieldCatalogLoading(false);
  }, [resultId]);

  const loadFieldCatalog = useCallback(async () => {
    const requestSeq = requestSeqRef.current + 1;
    requestSeqRef.current = requestSeq;
    if (!resultId) return;

    setFieldCatalogLoading(true);
    setFieldCatalogError(null);
    try {
      const data = await listResultFields(resultId);
      if (requestSeqRef.current !== requestSeq) return;
      setFieldCatalog(data);
      const names = data.fields.length > 0 ? data.fields : data.items.map(item => item.fieldName);
      const nextField = names[0] ?? null;
      if (nextField && (!selectedField || !names.includes(selectedField))) {
        setPreferredField(nextField);
      }
    } catch (err) {
      if (requestSeqRef.current === requestSeq) {
        setFieldCatalogError(err);
      }
    } finally {
      if (requestSeqRef.current === requestSeq) {
        setFieldCatalogLoading(false);
      }
    }
  }, [resultId, selectedField, setPreferredField]);

  return {
    fieldCatalog,
    fieldCatalogLoading,
    fieldCatalogError,
    loadFieldCatalog,
  };
}

interface ResultFieldFilesHookOptions {
  resultId: string | null;
  selectedField: string | null;
}

export function useResultFieldFiles({
  resultId,
  selectedField,
}: ResultFieldFilesHookOptions) {
  const [fieldFiles, setFieldFiles] = useState<ResultFieldFilesResponse | null>(null);
  const [fieldFilesLoading, setFieldFilesLoading] = useState(false);
  const [fieldFilesError, setFieldFilesError] = useState<unknown | null>(null);
  const [filters, setFilters] = useState<FieldFileFilters>(DEFAULT_FIELD_FILE_FILTERS);
  const requestSeqRef = useRef(0);

  useEffect(() => {
    requestSeqRef.current += 1;
    setFieldFiles(null);
    setFieldFilesError(null);
    setFieldFilesLoading(false);
    setFilters(DEFAULT_FIELD_FILE_FILTERS);
  }, [resultId]);

  const clearFieldFiles = useCallback(() => {
    requestSeqRef.current += 1;
    setFieldFiles(null);
    setFieldFilesError(null);
    setFieldFilesLoading(false);
  }, []);

  const loadFieldFiles = useCallback(async (
    field = selectedField,
    nextFilters = filters,
  ) => {
    const requestSeq = requestSeqRef.current + 1;
    requestSeqRef.current = requestSeq;
    if (!resultId || !field) return;

    const built = buildFieldFileParams(nextFilters);
    if (built.error) {
      setFieldFilesError({
        code: 'VALIDATION_ERROR',
        message: built.error,
        details: { invalidFields: ['fieldFileFilters'] },
      });
      setFieldFilesLoading(false);
      return;
    }

    setFieldFilesLoading(true);
    setFieldFilesError(null);
    try {
      const data = await listResultFieldFiles(resultId, field, built.params);
      if (requestSeqRef.current !== requestSeq) return;
      setFieldFiles(data);
    } catch (err) {
      if (requestSeqRef.current === requestSeq) {
        setFieldFilesError(err);
      }
    } finally {
      if (requestSeqRef.current === requestSeq) {
        setFieldFilesLoading(false);
      }
    }
  }, [filters, resultId, selectedField]);

  return {
    fieldFiles,
    fieldFilesLoading,
    fieldFilesError,
    filters,
    setFilters: setFilters as Dispatch<SetStateAction<FieldFileFilters>>,
    clearFieldFiles,
    loadFieldFiles,
  };
}

interface ResultDownloadHookOptions {
  resultId: string | null;
}

export function useResultDownload({ resultId }: ResultDownloadHookOptions) {
  const [downloadingFileId, setDownloadingFileId] = useState<string | null>(null);
  const [basicDownloadError, setBasicDownloadError] = useState<unknown | null>(null);
  const [fieldDownloadError, setFieldDownloadError] = useState<unknown | null>(null);
  const requestSeqRef = useRef(0);

  useEffect(() => {
    requestSeqRef.current += 1;
    setDownloadingFileId(null);
    setBasicDownloadError(null);
    setFieldDownloadError(null);
  }, [resultId]);

  const downloadFile = useCallback(async (
    file: { fileId: string; name?: string },
    scope: 'basic' | 'field',
  ) => {
    const requestSeq = requestSeqRef.current + 1;
    requestSeqRef.current = requestSeq;
    if (!resultId || !file.fileId) return;

    setDownloadingFileId(file.fileId);
    if (scope === 'basic') {
      setBasicDownloadError(null);
    } else {
      setFieldDownloadError(null);
    }
    try {
      const download = await downloadResultFile(resultId, file.fileId, file.name || file.fileId);
      if (requestSeqRef.current !== requestSeq) return;
      saveBlobDownload(download.blob, download.filename);
    } catch (err) {
      if (requestSeqRef.current !== requestSeq) return;
      if (scope === 'basic') {
        setBasicDownloadError(err);
      } else {
        setFieldDownloadError(err);
      }
    } finally {
      if (requestSeqRef.current === requestSeq) {
        setDownloadingFileId(null);
      }
    }
  }, [resultId]);

  return {
    downloadingFileId,
    basicDownloadError,
    fieldDownloadError,
    downloadFile,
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
