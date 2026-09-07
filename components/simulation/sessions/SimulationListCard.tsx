'use client';

import React from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  Loader2,
  RotateCcw,
  AlertCircle,
  FlaskConical,
  Circle,
  Clock,
  Loader,
  CheckCircle2,
  XCircle,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import {
  type SimulationSummary,
  type SimulationStatus,
} from '@/lib/api/simulations';
import { formatRelativeTime } from '@/lib/utils';
import { useSimulationList } from './useSimulationList';

interface SimulationListCardProps {
  currentSimulationId: string | null;
  onSelect: (sim: SimulationSummary) => void;
  refreshKey?: number;
  bare?: boolean;
}

const STATUS_META: Record<
  SimulationStatus,
  { label: string; tone: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  draft: { label: '초안', tone: 'text-[var(--pfm-text-muted,#64748b)]', Icon: Circle },
  ready: { label: '준비', tone: 'text-[var(--pfm-status-info,#1170bd)]', Icon: Circle },
  queued: { label: '대기중', tone: 'text-[var(--pfm-status-warning,#a15c07)]', Icon: Clock },
  running: { label: '실행', tone: 'text-[var(--pfm-status-info,#1170bd)]', Icon: Loader },
  completed: { label: '완료', tone: 'text-[var(--pfm-status-success,#166a4f)]', Icon: CheckCircle2 },
  failed: { label: '실패', tone: 'text-[var(--pfm-status-danger,#b23b47)]', Icon: XCircle },
};

export function SimulationListCard({
  currentSimulationId,
  onSelect,
  refreshKey,
  bare = false,
}: SimulationListCardProps) {
  const {
    items,
    allItems,
    visible,
    error,
    loading,
    safePage,
    totalPages,
    showPagination,
    setPage,
    refresh,
  } = useSimulationList({ refreshKey });

  const refreshButton = (
    <Button
      variant="ghost"
      size="icon"
      className="h-9 w-9 text-[var(--pfm-text-muted,#64748b)] [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
      onClick={refresh}
      disabled={loading}
      title="새로고침"
    >
      <RotateCcw className={`h-3.5 w-3.5 ${loading ? 'animate-spin motion-reduce:animate-none' : ''}`} />
    </Button>
  );

  const list = (
    <div className="space-y-2 text-[var(--pfm-text,#0f172a)]">
      {error && (
        <Alert variant="destructive" className="py-2">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription className="text-[0.8125rem]">{error}</AlertDescription>
        </Alert>
      )}

      {loading && !items && (
        <div className="flex items-center justify-center py-4">
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground motion-reduce:animate-none" />
        </div>
      )}

      {!loading && items && items.length === 0 && (
        <p className="py-3 text-[0.8125rem] text-[var(--pfm-text-muted,#64748b)]">
          아직 시뮬레이션이 없습니다.
        </p>
      )}

      {visible.map((simulation) => {
        const isActive = simulation.simulationId === currentSimulationId;
        const meta = STATUS_META[simulation.status];
        const StatusIcon = meta.Icon;
        const animateIcon = simulation.status === 'running';

        return (
          <button
            key={simulation.simulationId}
            type="button"
            onClick={() => onSelect(simulation)}
            className={`min-h-12 w-full rounded-[var(--pfm-radius-control,0.5rem)] border px-3 py-2.5 text-left transition-colors ${
              isActive
                ? 'border-[var(--pfm-primary,#1d4ed8)] bg-[var(--pfm-primary-soft,#eff6ff)]'
                : 'border-transparent hover:bg-[var(--pfm-surface-subtle,#f8fafc)]'
            }`}
          >
            <div className="flex items-start gap-2">
              {isActive && (
                <div className="mt-1 h-3 w-0.5 rounded-full bg-primary flex-shrink-0" />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <p className="truncate text-[0.8125rem] font-medium text-[var(--pfm-text,#0f172a)]">
                    {simulation.title || '제목 없음'}
                  </p>
                </div>
                <div className="mt-1 flex items-center gap-2 text-xs text-[var(--pfm-text-muted,#64748b)]">
                  <span className={`inline-flex items-center gap-1 ${meta.tone}`}>
                    <StatusIcon className={`h-2.5 w-2.5 ${simulation.status === 'ready' || simulation.status === 'running' ? 'text-primary' : ''} ${animateIcon ? 'animate-spin motion-reduce:animate-none' : ''}`} />
                    {meta.label}
                  </span>
                  <span className="truncate">
                    {formatRelativeTime(simulation.updatedAt)}
                  </span>
                </div>
              </div>
            </div>
          </button>
        );
      })}

      {showPagination && (
        <div className="flex items-center justify-between gap-2 pt-1">
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
            disabled={safePage <= 1}
            onClick={() => setPage(page => Math.max(1, page - 1))}
            title="이전"
          >
            <ChevronLeft className="h-3 w-3" />
          </Button>
          <span className="text-xs text-[var(--pfm-text-muted,#64748b)]">
            {safePage} / {totalPages}
            <span className="ml-1 opacity-70">({allItems.length})</span>
          </span>
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
            disabled={safePage >= totalPages}
            onClick={() => setPage(page => Math.min(totalPages, page + 1))}
            title="다음"
          >
            <ChevronRight className="h-3 w-3" />
          </Button>
        </div>
      )}
    </div>
  );

  if (bare) {
    return (
      <div className="space-y-3">
        {list}
      </div>
    );
  }

  return (
    <Card className="overflow-hidden rounded-[var(--pfm-radius-panel,0.75rem)] border-0 bg-[var(--pfm-surface,#fff)] shadow-none">
      <CardHeader className="border-b border-[var(--pfm-border,#e2e8f0)] px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-sm tracking-tight">
            <FlaskConical className="h-4 w-4" />
            시뮬레이션
          </CardTitle>
          {refreshButton}
        </div>
      </CardHeader>
      <CardContent className="p-4">{list}</CardContent>
    </Card>
  );
}
