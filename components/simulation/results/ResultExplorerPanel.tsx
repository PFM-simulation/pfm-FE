'use client';

import React, { useCallback, useEffect, useMemo } from 'react';
import {
  CheckCircle2,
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
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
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

interface ResultExplorerPanelProps {
  resultId: string | null;
  initialResult?: ResultSummary | null;
  actionsDisabled?: boolean;
  selectedField?: string | null;
  visualizationPending?: boolean;
  onSelectedFieldChange?: (field: string | null) => void;
  onOpenVisualization?: (result: ResultSummary, preferredField?: string | null) => void;
}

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
  const setPreferredField = useCallback((field: string | null) => {
    onSelectedFieldChange?.(field);
  }, [onSelectedFieldChange]);

  const {
    detail,
    detailLoading,
    detailError,
    loadDetail,
  } = useResultDetail({ resultId, selectedField, setPreferredField });
  const {
    downloadingFileId,
    basicDownloadError,
    downloadFile,
  } = useResultDownload({ resultId });

  const resultSummary = makeResultSummary(resultId ?? '', detail, initialResult);
  const resultStatusMeta = resultSummary ? RESULT_STATUS_META[resultSummary.status] : null;
  const ResultStatusIcon = resultStatusMeta?.Icon;
  const detailFieldNames = useMemo(() => getResultFieldNames(detail), [detail]);
  const setRecentSimulationFile = usePfmDraftStore(state => state.setRecentSimulationFile);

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
      <Card>
        <CardHeader className="py-3">
          <CardTitle className="flex min-w-0 items-center gap-2 text-sm">
            <FolderSearch className="h-4 w-4 text-primary" />
            <span className="truncate">Result Explorer</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 pt-0 text-xs text-muted-foreground">
          <p className="font-medium text-slate-700">선택 가능한 결과가 없습니다.</p>
          <p>
            시뮬레이션이 실패한 Task는 결과물이 생성되지 않아 이 영역에 열람할 Result가 없습니다.
            Task 표의 Result 열에서 결과 생성 여부를 확인하세요.
          </p>
        </CardContent>
      </Card>
    );
  }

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
        {detailError != null && <ApiErrorNotice error={detailError} compact showDetails />}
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
            <SummaryItem label="Total Size" value={formatBytes(summary.totalSizeBytes as number | null | undefined)} />
            <SummaryItem label="Current Timestep" value={summary.currentTimestep ?? summary.timestep} />
            <SummaryItem label="Temperature" value={summary.currentTemperature ?? summary.temperature} />
            <SummaryItem label="Solid Fraction" value={summary.solidFraction} />
            <SummaryItem label="Walltime" value={summary.walltime ?? summary.wallTimeSeconds} />
          </div>
          {detailFieldNames.length > 0 && (
            <section className="space-y-1.5">
              <h4 className="text-xs font-semibold">시각화 필드</h4>
              <div className="flex flex-wrap gap-1.5">
                {detailFieldNames.map(field => (
                  <button
                    key={field}
                    type="button"
                    className="max-w-full"
                    onClick={() => setPreferredField(field)}
                    title={`${field} 필드 선택`}
                  >
                    <Badge variant={field === selectedField ? 'default' : 'secondary'} className="max-w-full cursor-pointer truncate">
                      {field}
                    </Badge>
                  </button>
                ))}
              </div>
            </section>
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
                  onDownload={() => void downloadFile(file)}
                />
              ))}
            </div>
          )}
          {basicDownloadError != null && <ApiErrorNotice error={basicDownloadError} title="기본 파일 다운로드 실패" compact />}
        </section>

        <div className="grid gap-3 lg:grid-cols-2">
          <ExcerptBlock label="Log excerpt" text={summary.logExcerpt} totalLines={summary.logTotalLines} />
          <ExcerptBlock label="BASIC excerpt" text={summary.basicExcerpt} totalLines={summary.basicTotalLines} />
        </div>
      </CardContent>
    </Card>
  );
}
