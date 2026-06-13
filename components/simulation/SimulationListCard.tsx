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
  draft: { label: '초안', tone: 'text-muted-foreground', Icon: Circle },
  ready: { label: '준비', tone: 'text-blue-600 dark:text-blue-400', Icon: Circle },
  queued: { label: '대기중', tone: 'text-amber-600 dark:text-amber-400', Icon: Clock },
  running: { label: '실행', tone: 'text-amber-600 dark:text-amber-400', Icon: Loader },
  completed: { label: '완료', tone: 'text-green-600 dark:text-green-400', Icon: CheckCircle2 },
  failed: { label: '실패', tone: 'text-red-600 dark:text-red-400', Icon: XCircle },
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
      className="h-6 w-6"
      onClick={refresh}
      disabled={loading}
      title="새로고침"
    >
      <RotateCcw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
    </Button>
  );

  const list = (
    <div className="space-y-2">
      {error && (
        <Alert variant="destructive" className="py-2">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription className="text-xs">{error}</AlertDescription>
        </Alert>
      )}

      {loading && !items && (
        <div className="flex items-center justify-center py-4">
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
        </div>
      )}

      {!loading && items && items.length === 0 && (
        <p className="text-xs text-muted-foreground py-2">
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
            className={`w-full text-left rounded-md border px-3 py-2 transition-colors ${
              isActive
                ? 'bg-primary/5 border-primary/30'
                : 'border-transparent hover:bg-muted/50'
            }`}
          >
            <div className="flex items-start gap-2">
              {isActive && (
                <div className="mt-1 h-3 w-0.5 rounded-full bg-primary flex-shrink-0" />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <p className="text-xs font-medium text-foreground truncate">
                    {simulation.title || '제목 없음'}
                  </p>
                </div>
                <div className="mt-1 flex items-center gap-2 text-[10px] text-muted-foreground">
                  <span className={`inline-flex items-center gap-1 ${meta.tone}`}>
                    <StatusIcon className={`h-2.5 w-2.5 ${animateIcon ? 'animate-spin' : ''}`} />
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
            className="h-6 w-6"
            disabled={safePage <= 1}
            onClick={() => setPage(page => Math.max(1, page - 1))}
            title="이전"
          >
            <ChevronLeft className="h-3 w-3" />
          </Button>
          <span className="text-[10px] text-muted-foreground">
            {safePage} / {totalPages}
            <span className="ml-1 opacity-70">({allItems.length})</span>
          </span>
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6"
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
      <div className="space-y-2">
        {list}
      </div>
    );
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <FlaskConical className="h-4 w-4" />
            시뮬레이션
          </CardTitle>
          {refreshButton}
        </div>
      </CardHeader>
      <CardContent>{list}</CardContent>
    </Card>
  );
}
