'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eye,
  FileArchive,
  FileText,
  FolderSearch,
  Loader2,
  RefreshCw,
  Search,
  XCircle,
} from 'lucide-react';

import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  downloadResultFile,
  getResult,
  listResultFieldFiles,
  listResultFields,
  type ResultDetail,
  type ResultFieldFile,
  type ResultFieldFilesResponse,
  type ResultFieldSummary,
  type ResultFieldsResponse,
  type ResultFileSummary,
  type ResultSummary,
} from '@/lib/api/results';

interface ResultExplorerPanelProps {
  resultId: string | null;
  initialResult?: ResultSummary | null;
  actionsDisabled?: boolean;
  selectedField?: string | null;
  visualizationPending?: boolean;
  onSelectedFieldChange?: (field: string | null) => void;
  onOpenVisualization?: (result: ResultSummary, preferredField?: string | null) => void;
}

interface FieldFileFilters {
  page: string;
  size: string;
  timestep: string;
  fromTimestep: string;
  toTimestep: string;
}

const DEFAULT_FIELD_FILE_FILTERS: FieldFileFilters = {
  page: '1',
  size: '100',
  timestep: '',
  fromTimestep: '',
  toTimestep: '',
};

const RESULT_STATUS_META: Record<ResultSummary['status'], { label: string; className: string; Icon: React.ComponentType<{ className?: string }> }> = {
  completed: { label: '완료', className: 'text-green-600 dark:text-green-400', Icon: CheckCircle2 },
  failed: { label: '실패', className: 'text-red-600 dark:text-red-400', Icon: XCircle },
};

function formatDateTime(value: string | null | undefined) {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString();
}

function formatBytes(value: number | null | undefined) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '-';
  if (value === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let size = value;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit += 1;
  }
  return `${size.toFixed(size >= 10 || unit === 0 ? 0 : 1)} ${units[unit]}`;
}

function toDisplayValue(value: unknown) {
  if (value === null || value === undefined || value === '') return '-';
  if (typeof value === 'number') return Number.isInteger(value) ? String(value) : value.toFixed(4);
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'string') return value;
  return JSON.stringify(value);
}

function getSummaryArray(summary: ResultDetail['summary'], key: 'fields' | 'fieldSummaries') {
  const value = summary[key];
  return Array.isArray(value) ? value : [];
}

function getResultFieldNames(detail: ResultDetail | null) {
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

function getResultFieldSummaries(detail: ResultDetail | null): ResultFieldSummary[] {
  if (!detail) return [];
  return getSummaryArray(detail.summary, 'fieldSummaries')
    .filter((item): item is ResultFieldSummary =>
      !!item && typeof item === 'object' && 'fieldName' in item && typeof item.fieldName === 'string',
    );
}

function makeResultSummary(resultId: string, detail: ResultDetail | null, initialResult?: ResultSummary | null): ResultSummary | null {
  if (initialResult) return initialResult;
  if (!detail) return null;
  return {
    resultId,
    jobId: detail.jobId,
    status: detail.status,
    createdAt: detail.completedAt ?? '',
  };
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

function SummaryItem({ label, value }: { label: string; value: unknown }) {
  return (
    <div className="min-w-0 rounded-md bg-muted/30 px-2.5 py-2">
      <span className="block text-[10px] font-medium uppercase text-muted-foreground/80">{label}</span>
      <span className="block truncate text-xs text-foreground" title={toDisplayValue(value)}>
        {toDisplayValue(value)}
      </span>
    </div>
  );
}

function ExcerptBlock({ label, text, totalLines }: { label: string; text: unknown; totalLines: unknown }) {
  if (typeof text !== 'string' || text.trim() === '') return null;
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-xs font-semibold">{label}</h4>
        {totalLines !== undefined && totalLines !== null && (
          <span className="text-[10px] text-muted-foreground">total {toDisplayValue(totalLines)} lines</span>
        )}
      </div>
      <pre className="max-h-36 overflow-auto rounded-md bg-muted/40 p-2 text-[11px] leading-relaxed text-muted-foreground">
        {text}
      </pre>
    </div>
  );
}

function FileRow({
  file,
  downloading,
  onDownload,
}: {
  file: Pick<ResultFileSummary, 'fileId' | 'name' | 'type'> & { sizeBytes?: number | null; fieldName?: string; timestep?: number | null };
  downloading: boolean;
  onDownload: () => void;
}) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-md border bg-background px-2.5 py-2 text-xs">
      <div className="min-w-0">
        <div className="flex min-w-0 items-center gap-1.5">
          <FileArchive className="h-3.5 w-3.5 flex-shrink-0 text-muted-foreground" />
          <span className="truncate font-medium" title={file.name || file.fileId}>
            {file.name || file.fileId || 'download'}
          </span>
        </div>
        <div className="mt-0.5 flex flex-wrap gap-x-2 gap-y-0.5 text-[10px] text-muted-foreground">
          <span>{file.type}</span>
          {file.fieldName && <span>{file.fieldName}</span>}
          {file.timestep !== undefined && file.timestep !== null && <span>timestep {file.timestep}</span>}
          {'sizeBytes' in file && <span>{formatBytes(file.sizeBytes)}</span>}
        </div>
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-7 text-xs"
        disabled={downloading || !file.fileId}
        onClick={onDownload}
        title="파일 다운로드"
      >
        {downloading ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Download className="mr-1 h-3 w-3" />}
        받기
      </Button>
    </div>
  );
}

export function ResultExplorerPanel({
  resultId,
  initialResult = null,
  actionsDisabled = false,
  selectedField = null,
  visualizationPending = false,
  onSelectedFieldChange,
  onOpenVisualization,
}: ResultExplorerPanelProps) {
  const [detail, setDetail] = useState<ResultDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<unknown | null>(null);
  const [fieldCatalog, setFieldCatalog] = useState<ResultFieldsResponse | null>(null);
  const [fieldCatalogLoading, setFieldCatalogLoading] = useState(false);
  const [fieldCatalogError, setFieldCatalogError] = useState<unknown | null>(null);
  const [fieldFiles, setFieldFiles] = useState<ResultFieldFilesResponse | null>(null);
  const [fieldFilesLoading, setFieldFilesLoading] = useState(false);
  const [fieldFilesError, setFieldFilesError] = useState<unknown | null>(null);
  const [filters, setFilters] = useState<FieldFileFilters>(DEFAULT_FIELD_FILE_FILTERS);
  const [downloadingFileId, setDownloadingFileId] = useState<string | null>(null);
  const [basicDownloadError, setBasicDownloadError] = useState<unknown | null>(null);
  const [fieldDownloadError, setFieldDownloadError] = useState<unknown | null>(null);
  const detailRequestSeqRef = useRef(0);
  const selectedFieldRef = useRef(selectedField);

  const resultSummary = makeResultSummary(resultId ?? '', detail, initialResult);
  const resultStatusMeta = resultSummary ? RESULT_STATUS_META[resultSummary.status] : null;
  const ResultStatusIcon = resultStatusMeta?.Icon;
  const detailFieldNames = useMemo(() => getResultFieldNames(detail), [detail]);
  const detailFieldSummaries = useMemo(() => getResultFieldSummaries(detail), [detail]);
  const catalogFieldNames = useMemo(() => {
    if (!fieldCatalog) return [];
    return fieldCatalog.fields.length > 0
      ? fieldCatalog.fields
      : fieldCatalog.items.map(item => item.fieldName);
  }, [fieldCatalog]);

  const visibleFieldNames = catalogFieldNames.length > 0 ? catalogFieldNames : detailFieldNames;

  const setPreferredField = useCallback((field: string | null) => {
    selectedFieldRef.current = field;
    onSelectedFieldChange?.(field);
  }, [onSelectedFieldChange]);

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
    setFieldCatalog(null);
    setFieldCatalogError(null);
    setFieldFiles(null);
    setFieldFilesError(null);
    setFilters(DEFAULT_FIELD_FILE_FILTERS);
    setBasicDownloadError(null);
    setFieldDownloadError(null);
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

  const loadFieldCatalog = useCallback(async () => {
    if (!resultId) return;
    setFieldCatalogLoading(true);
    setFieldCatalogError(null);
    try {
      const data = await listResultFields(resultId);
      setFieldCatalog(data);
      const names = data.fields.length > 0 ? data.fields : data.items.map(item => item.fieldName);
      const nextField = names[0] ?? null;
      if (nextField && (!selectedField || !names.includes(selectedField))) {
        setPreferredField(nextField);
      }
    } catch (err) {
      setFieldCatalogError(err);
    } finally {
      setFieldCatalogLoading(false);
    }
  }, [resultId, selectedField, setPreferredField]);

  const loadFieldFiles = useCallback(async (
    field = selectedField,
    nextFilters = filters,
  ) => {
    if (!resultId || !field) return;
    const built = buildFieldFileParams(nextFilters);
    if (built.error) {
      setFieldFilesError({
        code: 'VALIDATION_ERROR',
        message: built.error,
        details: { invalidFields: ['fieldFileFilters'] },
      });
      return;
    }

    setFieldFilesLoading(true);
    setFieldFilesError(null);
    try {
      const data = await listResultFieldFiles(resultId, field, built.params);
      setFieldFiles(data);
    } catch (err) {
      setFieldFilesError(err);
    } finally {
      setFieldFilesLoading(false);
    }
  }, [filters, resultId, selectedField]);

  const selectField = useCallback((field: string) => {
    setPreferredField(field);
    setFieldFiles(null);
    setFieldFilesError(null);
    void loadFieldFiles(field);
  }, [loadFieldFiles, setPreferredField]);

  const downloadFile = useCallback(async (
    file: { fileId: string; name?: string },
    scope: 'basic' | 'field',
  ) => {
    if (!resultId || !file.fileId) return;
    setDownloadingFileId(file.fileId);
    if (scope === 'basic') {
      setBasicDownloadError(null);
    } else {
      setFieldDownloadError(null);
    }
    try {
      const download = await downloadResultFile(resultId, file.fileId, file.name || file.fileId);
      saveBlobDownload(download.blob, download.filename);
    } catch (err) {
      if (scope === 'basic') {
        setBasicDownloadError(err);
      } else {
        setFieldDownloadError(err);
      }
    } finally {
      setDownloadingFileId(null);
    }
  }, [resultId]);

  if (!resultId) {
    return (
      <Card>
        <CardContent className="py-4 text-xs text-muted-foreground">
          Result 탭에서 결과를 선택하면 상세와 파일을 확인할 수 있습니다.
        </CardContent>
      </Card>
    );
  }

  const fieldSummaries = fieldCatalog?.items ?? detailFieldSummaries;
  const files = detail?.files ?? [];
  const summary = detail?.summary ?? {};
  const canOpenVisualization = !!resultSummary && resultSummary.status === 'completed' && !!onOpenVisualization;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 py-3 max-md:py-2">
        <CardTitle className="flex min-w-0 items-center gap-2 text-sm max-md:text-xs">
          <FolderSearch className="h-4 w-4 text-primary max-md:h-3 max-md:w-3" />
          <span className="truncate">Result Explorer</span>
        </CardTitle>
        <div className="flex flex-shrink-0 items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-8 w-8"
            disabled={detailLoading}
            onClick={() => void loadDetail()}
            title="결과 상세 새로고침"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${detailLoading ? 'animate-spin' : ''}`} />
          </Button>
          {resultSummary && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 text-xs"
              disabled={actionsDisabled || !canOpenVisualization || visualizationPending}
              onClick={() => onOpenVisualization?.(resultSummary, selectedField)}
              title={
                actionsDisabled
                  ? '요청 처리 중'
                  : canOpenVisualization
                    ? '선택한 결과 시각화 열기'
                    : '완료된 결과만 시각화할 수 있습니다'
              }
            >
              {visualizationPending ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <Eye className="mr-1 h-3.5 w-3.5" />}
              시각화 열기
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4 pt-0">
        {detailError && <ApiErrorNotice error={detailError} compact showDetails />}
        {detailLoading && !detail && (
          <div className="flex items-center justify-center py-6">
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
          </div>
        )}

        <section className="space-y-2">
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <SummaryItem label="Result ID" value={resultId} />
            <div className="rounded-md bg-muted/30 px-2.5 py-2">
              <span className="block text-[10px] font-medium uppercase text-muted-foreground/80">Status</span>
              {resultStatusMeta && ResultStatusIcon ? (
                <span className={`inline-flex items-center gap-1 text-xs font-medium ${resultStatusMeta.className}`}>
                  <ResultStatusIcon className="h-3 w-3" />
                  {resultStatusMeta.label}
                </span>
              ) : (
                <span className="text-xs text-muted-foreground">-</span>
              )}
            </div>
            <SummaryItem label="Job Status" value={summary.jobStatus} />
            <SummaryItem label="Simulation" value={summary.simulationStatus} />
            <SummaryItem label="Completed" value={formatDateTime(detail?.completedAt ?? resultSummary?.createdAt)} />
            <SummaryItem label="Files" value={files.length} />
            <SummaryItem label="Total Size" value={formatBytes((summary.totalSizeBytes as number | null | undefined) ?? fieldCatalog?.totalSizeBytes)} />
            <SummaryItem label="Current Timestep" value={summary.currentTimestep ?? summary.timestep} />
            <SummaryItem label="Temperature" value={summary.currentTemperature ?? summary.temperature} />
            <SummaryItem label="Solid Fraction" value={summary.solidFraction} />
            <SummaryItem label="Walltime" value={summary.walltime ?? summary.wallTimeSeconds} />
            <SummaryItem label="Catalog" value={fieldCatalog?.catalogStatus ?? summary.catalogStatus} />
          </div>
          {detailFieldNames.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {detailFieldNames.map(field => (
                <Badge key={field} variant={field === selectedField ? 'default' : 'secondary'} className="max-w-full truncate">
                  {field}
                </Badge>
              ))}
            </div>
          )}
        </section>

        <section className="space-y-2">
          <h4 className="flex items-center gap-1.5 text-xs font-semibold">
            <FileText className="h-3.5 w-3.5 text-muted-foreground" />
            기본 파일
          </h4>
          {files.length === 0 ? (
            <p className="text-xs text-muted-foreground">상세 응답에 포함된 파일이 없습니다.</p>
          ) : (
            <div className="space-y-1.5">
              {files.map((file) => (
                <FileRow
                  key={file.fileId}
                  file={file}
                  downloading={downloadingFileId === file.fileId}
                  onDownload={() => void downloadFile(file, 'basic')}
                />
              ))}
            </div>
          )}
          {basicDownloadError && <ApiErrorNotice error={basicDownloadError} title="기본 파일 다운로드 실패" compact />}
        </section>

        <div className="grid gap-3 lg:grid-cols-2">
          <ExcerptBlock label="Log excerpt" text={summary.logExcerpt} totalLines={summary.logTotalLines} />
          <ExcerptBlock label="BASIC excerpt" text={summary.basicExcerpt} totalLines={summary.basicTotalLines} />
        </div>

        <section className="space-y-3 rounded-md border bg-muted/10 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-semibold">Field catalog</h4>
              <p className="text-[11px] text-muted-foreground">
                수동으로 불러온 필드에서 파일 목록을 조회합니다.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 text-xs"
              disabled={fieldCatalogLoading}
              onClick={() => void loadFieldCatalog()}
              title="필드 카탈로그 불러오기"
            >
              {fieldCatalogLoading ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Search className="mr-1 h-3 w-3" />}
              필드 카탈로그
            </Button>
          </div>

          {fieldCatalogError && <ApiErrorNotice error={fieldCatalogError} compact />}

          {fieldSummaries.length > 0 ? (
            <div className="grid gap-2 md:grid-cols-2">
              {fieldSummaries.map((field) => (
                <button
                  key={field.fieldName}
                  type="button"
                  className={`rounded-md border px-2.5 py-2 text-left text-xs transition-colors ${
                    selectedField === field.fieldName
                      ? 'border-primary/50 bg-primary/10'
                      : 'border-border bg-background hover:border-primary/30'
                  }`}
                  onClick={() => selectField(field.fieldName)}
                >
                  <span className="block truncate font-medium" title={field.fieldName}>{field.fieldName}</span>
                  <span className="mt-1 block text-[10px] text-muted-foreground">
                    files {field.cachedFileCount} · timestep {field.firstTimestep ?? '-'}-{field.lastTimestep ?? '-'} · {formatBytes(field.totalSizeBytes)}
                  </span>
                </button>
              ))}
            </div>
          ) : visibleFieldNames.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {visibleFieldNames.map(field => (
                <Button
                  key={field}
                  type="button"
                  variant={selectedField === field ? 'default' : 'outline'}
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() => selectField(field)}
                >
                  {field}
                </Button>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              아직 표시할 field 정보가 없습니다. 카탈로그를 불러오면 라이브 field 요약을 확인합니다.
            </p>
          )}

          <div className="grid gap-2 md:grid-cols-5">
            <div className="space-y-1">
              <Label className="text-[10px]">Page</Label>
              <Input aria-label="field file page" className="h-8 text-xs" value={filters.page} inputMode="numeric" onChange={(event) => setFilters(prev => ({ ...prev, page: event.target.value }))} />
            </div>
            <div className="space-y-1">
              <Label className="text-[10px]">Size</Label>
              <Input aria-label="field file size" className="h-8 text-xs" value={filters.size} inputMode="numeric" onChange={(event) => setFilters(prev => ({ ...prev, size: event.target.value }))} />
            </div>
            <div className="space-y-1">
              <Label className="text-[10px]">Timestep</Label>
              <Input aria-label="field file timestep" className="h-8 text-xs" value={filters.timestep} inputMode="numeric" onChange={(event) => setFilters(prev => ({ ...prev, timestep: event.target.value }))} />
            </div>
            <div className="space-y-1">
              <Label className="text-[10px]">From</Label>
              <Input aria-label="field file from timestep" className="h-8 text-xs" value={filters.fromTimestep} inputMode="numeric" onChange={(event) => setFilters(prev => ({ ...prev, fromTimestep: event.target.value }))} />
            </div>
            <div className="space-y-1">
              <Label className="text-[10px]">To</Label>
              <Input aria-label="field file to timestep" className="h-8 text-xs" value={filters.toTimestep} inputMode="numeric" onChange={(event) => setFilters(prev => ({ ...prev, toTimestep: event.target.value }))} />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 text-xs"
              disabled={!selectedField || fieldFilesLoading}
              onClick={() => void loadFieldFiles()}
            >
              {fieldFilesLoading ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Search className="mr-1 h-3 w-3" />}
              파일 조회
            </Button>
            {selectedField && (
              <span className="text-[11px] text-muted-foreground">
                selected field: <span className="font-mono">{selectedField}</span>
              </span>
            )}
          </div>

          {fieldFilesError && <ApiErrorNotice error={fieldFilesError} compact />}
          {fieldDownloadError && <ApiErrorNotice error={fieldDownloadError} title="필드 파일 다운로드 실패" compact />}

          {fieldFiles && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                <span>{fieldFiles.fieldName} · {fieldFiles.total} files · page {fieldFiles.page}</span>
                <span>{fieldFiles.catalogStatus}</span>
              </div>
              {fieldFiles.items.length === 0 ? (
                <Alert className="py-2">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription className="text-xs">해당 필터에 맞는 field 파일이 없습니다.</AlertDescription>
                </Alert>
              ) : (
                <div className="space-y-1.5">
                  {fieldFiles.items.map((file: ResultFieldFile) => (
                    <FileRow
                      key={file.fileId}
                      file={file}
                      downloading={downloadingFileId === file.fileId}
                      onDownload={() => void downloadFile(file, 'field')}
                    />
                  ))}
                </div>
              )}
              <div className="flex items-center justify-end gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs"
                  disabled={fieldFilesLoading || fieldFiles.page <= 1}
                  onClick={() => {
                    const nextFilters = {
                      ...filters,
                      page: String(Math.max(1, Number(filters.page || '1') - 1)),
                    };
                    setFilters(nextFilters);
                    void loadFieldFiles(selectedField, nextFilters);
                  }}
                >
                  이전
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs"
                  disabled={fieldFilesLoading || !fieldFiles.hasNext}
                  onClick={() => {
                    const nextFilters = {
                      ...filters,
                      page: String(Number(filters.page || '1') + 1),
                    };
                    setFilters(nextFilters);
                    void loadFieldFiles(selectedField, nextFilters);
                  }}
                >
                  다음
                </Button>
              </div>
            </div>
          )}
        </section>
      </CardContent>
    </Card>
  );
}
