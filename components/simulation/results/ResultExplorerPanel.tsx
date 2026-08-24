'use client';

import React, { useCallback, useEffect, useMemo } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  Download,
  Eye,
  FileArchive,
  FileText,
  FolderSearch,
  Loader2,
  RefreshCw,
  XCircle,
} from 'lucide-react';

import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import { VisualizationRequestButtonContent } from '@/components/simulation/workbench/VisualizationRequestButtonContent';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  type ResultDetail,
  type ResultFileSummary,
  type ResultSummary,
} from '@/lib/api/results';
import {
  getResultFieldNames,
  makeResultSummary,
  useResultDetail,
  useResultDownload,
} from '@/components/simulation/results/useResultExplorerData';
import { usePfmDraftStore } from '@/components/simulation/sessions/usePfmDraftStore';
import {
  getResultStatusTone,
  PfmMetricTile,
  PfmStatusPill,
  RESULT_SUBTLE_SURFACE_STYLE,
  RESULT_SURFACE_STYLE,
} from '@/components/simulation/results/ResultPresentation';

interface ResultExplorerPanelProps {
  resultId: string | null;
  initialResult?: ResultSummary | null;
  initialDetail?: ResultDetail | null;
  requestResultDetail?: (resultId: string) => Promise<ResultDetail>;
  /**
   * Task 표에 열람 가능한 결과가 하나라도 있는지. 결과가 있는데 아직 선택하지 않은 상태와
   * 결과 자체가 없는 상태를 구분해 안내하기 위해 필요하다.
   */
  hasSelectableResults?: boolean;
  actionsDisabled?: boolean;
  selectedField?: string | null;
  visualizationPending?: boolean;
  onSelectedFieldChange?: (field: string | null) => void;
  onDetailChange?: (detail: ResultDetail) => void;
  onOpenVisualization?: (result: ResultSummary, preferredField?: string | null) => void;
}

const RESULT_STATUS_META: Record<ResultSummary['status'], { label: string; Icon: React.ComponentType<{ className?: string }> }> = {
  completed: { label: '완료', Icon: CheckCircle2 },
  failed: { label: '실패', Icon: XCircle },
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

function SummaryItem({ label, value }: { label: string; value: unknown }) {
  const displayValue = toDisplayValue(value);
  return <PfmMetricTile label={label} value={displayValue} title={displayValue} />;
}

function ExcerptBlock({ label, text, totalLines }: { label: string; text: unknown; totalLines: unknown }) {
  if (typeof text !== 'string' || text.trim() === '') return null;
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-xs font-semibold">{label}</h4>
        {totalLines !== undefined && totalLines !== null && (
          <span className="text-xs text-[var(--pfm-text-muted,#64748b)]">total {toDisplayValue(totalLines)} lines</span>
        )}
      </div>
      <pre className="max-h-36 overflow-auto rounded-[var(--pfm-radius-control,8px)] border p-3 text-xs leading-relaxed text-[var(--pfm-text-muted,#64748b)]" style={RESULT_SUBTLE_SURFACE_STYLE}>
        {text}
      </pre>
    </div>
  );
}

function FileRow({
  file,
  downloading,
  downloadError,
  onDownload,
}: {
  file: Pick<ResultFileSummary, 'fileId' | 'name' | 'type'> & { sizeBytes?: number | null; fieldName?: string; timestep?: number | null };
  downloading: boolean;
  downloadError?: unknown;
  onDownload: () => void;
}) {
  return (
    <div className="space-y-1.5">
      <div
        className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-[var(--pfm-radius-control,8px)] border px-3 py-2.5 text-[13px]"
        style={RESULT_SURFACE_STYLE}
      >
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-1.5">
            <FileArchive className="h-3.5 w-3.5 flex-shrink-0 text-muted-foreground" />
            <span className="truncate font-medium" title={file.name || file.fileId}>
              {file.name || file.fileId || 'download'}
            </span>
          </div>
          <div className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5 text-xs text-[var(--pfm-text-muted,#64748b)]">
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
          className="min-h-9 rounded-[var(--pfm-radius-control,8px)] text-[13px] [@media(pointer:coarse)]:min-h-11"
          disabled={downloading || !file.fileId}
          onClick={onDownload}
          title="파일 다운로드"
        >
          {downloading ? <Loader2 className="mr-1 h-3 w-3 animate-spin motion-reduce:animate-none" /> : <Download className="mr-1 h-3 w-3" />}
          받기
        </Button>
      </div>
      {downloadError != null && (
        <ApiErrorNotice error={downloadError} title="기본 파일 다운로드 실패" compact />
      )}
    </div>
  );
}

export function ResultExplorerPanel({
  resultId,
  initialResult = null,
  initialDetail = null,
  requestResultDetail,
  hasSelectableResults = false,
  actionsDisabled = false,
  selectedField = null,
  visualizationPending = false,
  onSelectedFieldChange,
  onDetailChange,
  onOpenVisualization,
}: ResultExplorerPanelProps) {
  const setPreferredField = useCallback((field: string | null) => {
    onSelectedFieldChange?.(field);
  }, [onSelectedFieldChange]);

  const {
    detail,
    detailLoading,
    detailError,
    loadDetail,
  } = useResultDetail({
    resultId,
    initialDetail,
    requestResultDetail,
    selectedField,
    setPreferredField,
  });
  const {
    downloadStatesByFileId,
    downloadFile,
  } = useResultDownload({ resultId });

  const resultSummary = makeResultSummary(resultId ?? '', detail, initialResult);
  const resultStatusMeta = resultSummary ? RESULT_STATUS_META[resultSummary.status] : null;
  const ResultStatusIcon = resultStatusMeta?.Icon;
  const detailFieldNames = useMemo(() => getResultFieldNames(detail), [detail]);
  const setRecentSimulationFile = usePfmDraftStore(state => state.setRecentSimulationFile);

  useEffect(() => {
    if (detail) onDetailChange?.(detail);
  }, [detail, onDetailChange]);

  useEffect(() => {
    if (!detail) return;

    const logExcerpt = typeof detail.summary.logExcerpt === 'string'
      ? detail.summary.logExcerpt.trim()
      : '';
    const basicExcerpt = typeof detail.summary.basicExcerpt === 'string'
      ? detail.summary.basicExcerpt.trim()
      : '';
    const sections = [
      logExcerpt ? `# Log excerpt\n${logExcerpt}` : '',
      basicExcerpt ? `# BASIC excerpt\n${basicExcerpt}` : '',
    ].filter(Boolean);

    if (sections.length === 0) return;

    setRecentSimulationFile({
      simulationId: detail.simulationId,
      resultId: detail.resultId,
      fileId: `${detail.resultId}:excerpt`,
      name: 'Result Explorer excerpts',
      source: 'result-excerpt',
      content: sections.join('\n\n'),
      metadata: {
        resultStatus: detail.status,
        fileCount: detail.files.length,
      },
    });
  }, [detail, setRecentSimulationFile]);

  if (!resultId) {
    return (
      <Card className="shadow-none" style={RESULT_SURFACE_STYLE}>
        <CardHeader className="p-4 md:p-5">
          <CardTitle className="flex min-w-0 items-center gap-2 text-base">
            <FolderSearch className="h-4 w-4 text-[var(--pfm-primary,#1e3a5f)]" />
            <span className="truncate">Result Explorer</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 p-4 pt-0 text-[13px] leading-5 text-[var(--pfm-text-muted,#64748b)] md:p-5 md:pt-0">
          {hasSelectableResults ? (
            <>
              <p className="font-medium text-[var(--pfm-text,#0f172a)]">열람할 결과를 선택해주세요.</p>
              <p>위 Task 표의 Result 열에서 결과를 클릭하면 이 영역에 상세 정보와 파일 목록이 표시됩니다.</p>
            </>
          ) : (
            <>
              <p className="font-medium text-[var(--pfm-text,#0f172a)]">선택 가능한 결과가 없습니다.</p>
              <p>
                시뮬레이션이 실패한 Task는 결과물이 생성되지 않아 이 영역에 열람할 Result가 없습니다.
                Task 표의 Result 열에서 결과 생성 여부를 확인하세요.
              </p>
            </>
          )}
        </CardContent>
      </Card>
    );
  }

  const files = detail?.files ?? [];
  const summary = detail?.summary ?? {};
  const canOpenVisualization = !!resultSummary && resultSummary.status === 'completed' && !!onOpenVisualization;
  const technicalMetrics = [
    { label: 'Job Status', value: summary.jobStatus },
    { label: 'Simulation', value: summary.simulationStatus },
    { label: 'Total Size', value: formatBytes(summary.totalSizeBytes as number | null | undefined) },
    { label: 'Current Timestep', value: summary.currentTimestep ?? summary.timestep },
    { label: 'Temperature', value: summary.currentTemperature ?? summary.temperature },
    { label: 'Solid Fraction', value: summary.solidFraction },
    { label: 'Walltime', value: summary.walltime ?? summary.wallTimeSeconds },
  ];

  return (
    <Card className="shadow-none" style={RESULT_SURFACE_STYLE}>
      <CardHeader className="flex flex-col items-stretch gap-3 p-4 sm:flex-row sm:items-center sm:justify-between md:p-5">
        <CardTitle className="flex min-w-0 items-center gap-2 text-base">
          <FolderSearch className="h-4 w-4 shrink-0 text-[var(--pfm-primary,#1e3a5f)]" />
          <span className="break-words leading-tight">Result Explorer</span>
        </CardTitle>
        <div className="flex flex-shrink-0 items-center self-end gap-1.5 sm:self-auto">
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-9 w-9 rounded-[var(--pfm-radius-control,8px)] [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
            disabled={detailLoading}
            onClick={() => void loadDetail()}
            title="결과 상세 새로고침"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${detailLoading ? 'animate-spin motion-reduce:animate-none' : ''}`} />
          </Button>
          {resultSummary && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-9 rounded-[var(--pfm-radius-control,8px)] text-[13px] [@media(pointer:coarse)]:min-h-11"
              disabled={actionsDisabled || !canOpenVisualization || visualizationPending}
              onClick={() => onOpenVisualization?.(resultSummary, selectedField)}
              title={
                visualizationPending
                  ? '시각화 요청 중'
                  : actionsDisabled
                    ? '요청 처리 중'
                    : canOpenVisualization
                      ? '선택한 결과 시각화 열기'
                      : '완료된 결과만 시각화할 수 있습니다'
              }
            >
              <VisualizationRequestButtonContent
                icon={<Eye className="mr-1 h-3.5 w-3.5" />}
                label="시각화 열기"
                isPending={visualizationPending}
                pendingLabel="시각화 요청 중"
              />
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-5 p-4 pt-0 md:p-5 md:pt-0">
        {detailError != null && <ApiErrorNotice error={detailError} compact showDetails />}
        {detailLoading && !detail && (
          <div className="flex items-center justify-center py-6">
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground motion-reduce:animate-none" />
          </div>
        )}

        <section className="space-y-3" aria-label="Result summary">
          <dl className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <SummaryItem label="Result ID" value={resultId} />
            <PfmMetricTile
              label="Status"
              value={resultSummary && resultStatusMeta && ResultStatusIcon
                ? (
                    <PfmStatusPill
                      label={resultStatusMeta.label}
                      tone={getResultStatusTone(resultSummary.status)}
                      icon={ResultStatusIcon}
                    />
                  )
                : '-'}
            />
            <SummaryItem label="Completed" value={formatDateTime(detail?.completedAt ?? resultSummary?.createdAt)} />
            <SummaryItem label="Files" value={files.length} />
          </dl>

          <details
            className="group overflow-hidden rounded-[var(--pfm-radius-control,8px)] border sm:hidden"
            style={RESULT_SUBTLE_SURFACE_STYLE}
          >
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between px-3 text-[13px] font-semibold text-[var(--pfm-primary,#1e3a5f)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--pfm-primary,#1e3a5f)] [&::-webkit-details-marker]:hidden">
              Technical details
              <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
            </summary>
            <dl className="grid grid-cols-2 gap-2 border-t p-3">
              {technicalMetrics.map(metric => (
                <SummaryItem key={metric.label} label={metric.label} value={metric.value} />
              ))}
            </dl>
          </details>

          <dl className="hidden gap-2 sm:grid sm:grid-cols-2 lg:grid-cols-4">
            {technicalMetrics.map(metric => (
              <SummaryItem key={metric.label} label={metric.label} value={metric.value} />
            ))}
          </dl>
          {detailFieldNames.length > 0 && (
            <section className="space-y-2">
              <h4 className="text-[13px] font-semibold">시각화 필드</h4>
              <div className="flex flex-wrap gap-2">
                {detailFieldNames.map(field => (
                  <button
                    key={field}
                    type="button"
                    className="min-h-9 max-w-full rounded-[var(--pfm-radius-control,8px)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pfm-primary,#1e3a5f)] [@media(pointer:coarse)]:min-h-11"
                    onClick={() => setPreferredField(field)}
                    aria-pressed={field === selectedField}
                    title={`${field} 필드 선택`}
                  >
                    <Badge variant={field === selectedField ? 'default' : 'secondary'} className="max-w-full cursor-pointer truncate text-xs">
                      {field}
                    </Badge>
                  </button>
                ))}
              </div>
            </section>
          )}
        </section>

        <section className="space-y-2.5">
          <h4 className="flex items-center gap-1.5 text-[13px] font-semibold">
            <FileText className="h-3.5 w-3.5 text-muted-foreground" />
            기본 파일
          </h4>
          {files.length === 0 ? (
            <p className="text-[13px] text-[var(--pfm-text-muted,#64748b)]">상세 응답에 포함된 파일이 없습니다.</p>
          ) : (
            <div className="space-y-1.5">
              {files.map((file) => {
                const downloadState = downloadStatesByFileId.get(file.fileId);
                return (
                  <FileRow
                    key={file.fileId}
                    file={file}
                    downloading={downloadState?.status === 'pending'}
                    downloadError={downloadState?.status === 'error'
                      ? downloadState.error
                      : undefined}
                    onDownload={() => void downloadFile(file)}
                  />
                );
              })}
            </div>
          )}
        </section>

        <div className="grid gap-3 lg:grid-cols-2">
          <ExcerptBlock label="Log excerpt" text={summary.logExcerpt} totalLines={summary.logTotalLines} />
          <ExcerptBlock label="BASIC excerpt" text={summary.basicExcerpt} totalLines={summary.basicTotalLines} />
        </div>
      </CardContent>
    </Card>
  );
}
