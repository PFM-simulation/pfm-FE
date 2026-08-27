'use client';

import React, { useCallback, useEffect } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  FolderSearch,
  Loader2,
  RefreshCw,
  XCircle,
} from 'lucide-react';

import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  type ResultDetail,
  type ResultSummary,
} from '@/lib/api/results';
import {
  makeResultSummary,
  useResultDetail,
} from '@/components/simulation/results/useResultExplorerData';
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
  selectedField?: string | null;
  onSelectedFieldChange?: (field: string | null) => void;
  onDetailChange?: (detail: ResultDetail) => void;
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

export function ResultExplorerPanel({
  resultId,
  initialResult = null,
  initialDetail = null,
  requestResultDetail,
  hasSelectableResults = false,
  selectedField = null,
  onSelectedFieldChange,
  onDetailChange,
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
  const resultSummary = makeResultSummary(resultId ?? '', detail, initialResult);
  const resultStatusMeta = resultSummary ? RESULT_STATUS_META[resultSummary.status] : null;
  const ResultStatusIcon = resultStatusMeta?.Icon;

  useEffect(() => {
    if (detail) onDetailChange?.(detail);
  }, [detail, onDetailChange]);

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

  const summary = detail?.summary ?? {};
  const technicalMetrics = [
    { label: 'Job Status', value: summary.jobStatus },
    { label: 'Temperature', value: summary.currentTemperature ?? summary.temperature },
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
          <dl className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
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

          <dl className="hidden gap-2 sm:grid sm:grid-cols-2">
            {technicalMetrics.map(metric => (
              <SummaryItem key={metric.label} label={metric.label} value={metric.value} />
            ))}
          </dl>
        </section>
      </CardContent>
    </Card>
  );
}
