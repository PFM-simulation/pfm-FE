'use client';

import React, { useEffect, useState, useCallback } from 'react';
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
  listSimulations,
  type SimulationSummary,
  type SimulationStatus,
} from '@/lib/api/simulations';
import { formatRelativeTime } from '@/lib/utils';
import { ApiError } from '@/lib/apiClient';

const PAGE_SIZE = 10;
// 명세상 GET /simulations 의 size 최대값. 한 번에 받아 클라이언트에서 페이지네이션한다.
const FETCH_SIZE = 100;

interface SimulationListCardProps {
  currentSimulationId: string | null;
  onSelect: (sim: SimulationSummary) => void;
  refreshKey?: number;
  // true 면 Card / CardHeader / CardContent 래퍼 없이 본문만 렌더한다.
  // 통합 탭 카드 (WorkspaceTabsCard) 안에서 사용한다.
  bare?: boolean;
}

const STATUS_META: Record<SimulationStatus, { label: string; tone: string; Icon: React.ComponentType<{ className?: string }> }> = {
  draft:     { label: '초안',  tone: 'text-muted-foreground',                  Icon: Circle },
  ready:     { label: '준비',  tone: 'text-blue-600 dark:text-blue-400',       Icon: Circle },
  queued:    { label: '큐',    tone: 'text-amber-600 dark:text-amber-400',     Icon: Clock },
  running:   { label: '실행',  tone: 'text-amber-600 dark:text-amber-400',     Icon: Loader },
  completed: { label: '완료',  tone: 'text-green-600 dark:text-green-400',     Icon: CheckCircle2 },
  failed:    { label: '실패',  tone: 'text-red-600 dark:text-red-400',         Icon: XCircle },
};

export function SimulationListCard({
  currentSimulationId,
  onSelect,
  refreshKey,
  bare = false,
}: SimulationListCardProps) {
  const [items, setItems] = useState<SimulationSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);

  const fetchItems = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // 명세상 정렬은 updatedAt DESC. 한 번에 최대 100개 받아 클라이언트에서 페이지네이션.
      const data = await listSimulations({ size: FETCH_SIZE });
      setItems(data.items);
      setPage(1);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : '시뮬레이션 목록을 불러오지 못했습니다.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchItems();
  }, [fetchItems, refreshKey]);

  const allItems = items ?? [];
  const totalPages = Math.max(1, Math.ceil(allItems.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const visible = allItems.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const showPagination = allItems.length > PAGE_SIZE;

  const refreshButton = (
    <Button
      variant="ghost"
      size="icon"
      className="h-6 w-6"
      onClick={fetchItems}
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

      {visible.map((s) => {
        const isActive = s.simulationId === currentSimulationId;
        const meta = STATUS_META[s.status];
        const StatusIcon = meta.Icon;
        // queued 는 정적 Clock, running 만 회전 → 두 상태를 시각적으로 구별
        const animateIcon = s.status === 'running';
        return (
          <button
            key={s.simulationId}
            type="button"
            onClick={() => onSelect(s)}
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
                    {s.title || '제목 없음'}
                  </p>
                </div>
                <div className="mt-1 flex items-center gap-2 text-[10px] text-muted-foreground">
                  <span className={`inline-flex items-center gap-1 ${meta.tone}`}>
                    <StatusIcon className={`h-2.5 w-2.5 ${animateIcon ? 'animate-spin' : ''}`} />
                    {meta.label}
                  </span>
                  <span className="truncate">
                    {formatRelativeTime(s.updatedAt)}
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
            onClick={() => setPage((p) => Math.max(1, p - 1))}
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
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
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
        <div className="flex items-center justify-end">{refreshButton}</div>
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
            내 시뮬레이션
          </CardTitle>
          {refreshButton}
        </div>
      </CardHeader>
      <CardContent>{list}</CardContent>
    </Card>
  );
}
