'use client';

import React, { useCallback, useEffect } from 'react';
import {
  CheckCircle2,
  Loader2,
  RefreshCw,
  XCircle,
} from 'lucide-react';

import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import { InterfaceThicknessPanel } from '@/components/simulation/interface-thickness/InterfaceThicknessPanel';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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
  RESULT_SURFACE_STYLE,
} from '@/components/simulation/results/ResultPresentation';

interface ResultExplorerPanelProps {
  resultId: string | null;
  runningNodesValue?: string | null;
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

function SummaryItem({
  label,
  value,
  wrapValue = false,
}: {
  label: string;
  value: unknown;
  wrapValue?: boolean;
}) {
  const displayValue = toDisplayValue(value);
  return (
    <PfmMetricTile
      label={label}
      value={displayValue}
      title={displayValue}
      borderless
      wrapValue={wrapValue}
    />
  );
}

export function ResultExplorerPanel({
  resultId,
  runningNodesValue = null,
  initialResult = null,
  initialDetail = null,
  requestResultDetail,
  hasSelectableResults = false,
  selectedField = null,
  onSelectedFieldChange,
  onDetailChange,
}: ResultExplorerPanelProps) {
  const { t } = useOptionalLanguage();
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
      <Card className="border-0 shadow-none" style={RESULT_SURFACE_STYLE}>
        <CardContent className="space-y-2 p-4 text-[0.8125rem] leading-5 text-[var(--pfm-text-muted,#64748b)] md:p-5">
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
  return (
    <Card className="relative border-0 shadow-none" style={RESULT_SURFACE_STYLE}>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="absolute right-1 top-1 z-10 !h-6 !w-6 rounded-md p-0 after:absolute after:-inset-2.5 after:content-[''] [&_svg]:!size-3"
        disabled={detailLoading}
        onClick={() => void loadDetail()}
        title="결과 상세 새로고침"
        aria-label="결과 상세 새로고침"
      >
        <RefreshCw className={`h-3 w-3 ${detailLoading ? 'animate-spin motion-reduce:animate-none' : ''}`} aria-hidden="true" />
      </Button>
      <CardContent className="space-y-5 p-4 pt-8 md:p-5 md:pt-8">
        {detailError != null && <ApiErrorNotice error={detailError} compact showDetails />}
        {detailLoading && !detail && (
          <div className="flex items-center justify-center py-6">
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground motion-reduce:animate-none" />
          </div>
        )}

        <section className="space-y-3" aria-label="Result summary">
          <dl className="grid gap-2">
            <SummaryItem label="Result ID" value={resultId} wrapValue />
            <PfmMetricTile
              label="Status"
              borderless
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

          <dl className="grid gap-2">
            <SummaryItem label="Job Status" value={summary.jobStatus} />
            {runningNodesValue !== null && (
              <SummaryItem label={t('simulation2.visualization.runningNodes')} value={runningNodesValue} wrapValue />
            )}
            <SummaryItem label="Temperature" value={summary.currentTemperature ?? summary.temperature} />
          </dl>
        </section>
        {(detail?.sourceType ?? initialResult?.sourceType) !== 'uploaded' && (
          <InterfaceThicknessPanel key={resultId} resultId={resultId} />
        )}
      </CardContent>
    </Card>
  );
}
