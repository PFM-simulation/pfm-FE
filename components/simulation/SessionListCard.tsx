'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Loader2, Plus, RotateCcw, MessageSquare, AlertCircle, ChevronDown, ChevronUp } from 'lucide-react';
import {
  listChatSessions,
  type ChatSessionSummary,
} from '@/lib/api/chatSessions';
import { formatRelativeTime } from '@/lib/utils';
import { ApiError } from '@/lib/apiClient';

const MAX_VISIBLE = 10;

interface SessionListCardProps {
  currentSessionId: string | null;
  onSelect: (sessionId: string) => void;
  onNew: () => void;
  refreshKey?: number;
  // true 면 Card / CardHeader / CardContent 래퍼 없이 본문만 렌더한다.
  // 통합 탭 카드 (WorkspaceTabsCard) 안에서 사용한다.
  bare?: boolean;
}

export function SessionListCard({
  currentSessionId,
  onSelect,
  onNew,
  refreshKey,
  bare = false,
}: SessionListCardProps) {
  const [sessions, setSessions] = useState<ChatSessionSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const fetchSessions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { items } = await listChatSessions();
      setSessions(items);
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : '세션 목록을 불러오지 못했습니다.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions, refreshKey]);

  const allSessions = sessions ?? [];
  const hasMore = allSessions.length > MAX_VISIBLE;
  const visible = expanded ? allSessions : allSessions.slice(0, MAX_VISIBLE);

  const actionButtons = (
    <div className="flex items-center gap-1">
      <Button
        variant="ghost"
        size="icon"
        className="h-6 w-6"
        onClick={fetchSessions}
        disabled={loading}
        title="새로고침"
      >
        <RotateCcw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="h-6 w-6"
        onClick={onNew}
        title="새 채팅"
      >
        <Plus className="h-3 w-3" />
      </Button>
    </div>
  );

  const list = (
    <div className="space-y-2">
      {error && (
        <Alert variant="destructive" className="py-2">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription className="text-xs">{error}</AlertDescription>
        </Alert>
      )}

      {loading && !sessions && (
        <div className="flex items-center justify-center py-4">
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
        </div>
      )}

      {!loading && sessions && sessions.length === 0 && (
        <p className="text-xs text-muted-foreground py-2">
          아직 세션이 없습니다. 아래에서 첫 메시지를 보내보세요.
        </p>
      )}

      {visible.map((s) => {
        const isActive = s.sessionId === currentSessionId;
        return (
          <button
            key={s.sessionId}
            type="button"
            onClick={() => onSelect(s.sessionId)}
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
                  {s.linkedSimulationId && (
                    <div
                      className="h-1.5 w-1.5 rounded-full bg-green-500 flex-shrink-0"
                      title="시뮬레이션 연결됨"
                    />
                  )}
                </div>
                <p className="text-[10px] text-muted-foreground mt-0.5">
                  {formatRelativeTime(s.updatedAt)}
                </p>
              </div>
            </div>
          </button>
        );
      })}

      {hasMore && (
        <Button
          variant="ghost"
          size="sm"
          className="w-full h-7 text-[10px] text-muted-foreground hover:text-foreground"
          onClick={() => setExpanded((v) => !v)}
        >
          {expanded ? (
            <>
              <ChevronUp className="h-3 w-3 mr-1" />
              접기
            </>
          ) : (
            <>
              <ChevronDown className="h-3 w-3 mr-1" />
              +{allSessions.length - MAX_VISIBLE}개 더보기
            </>
          )}
        </Button>
      )}
    </div>
  );

  if (bare) {
    return (
      <div className="space-y-2">
        <div className="flex items-center justify-end">{actionButtons}</div>
        {list}
      </div>
    );
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <MessageSquare className="h-4 w-4" />
            내 세션
          </CardTitle>
          {actionButtons}
        </div>
      </CardHeader>
      <CardContent>{list}</CardContent>
    </Card>
  );
}
