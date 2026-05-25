'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Loader2,
  Plus,
  RotateCcw,
  MessageSquare,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Trash2,
} from 'lucide-react';
import {
  deleteChatSession,
  listChatSessions,
  type ChatSessionSummary,
  type DeleteChatSessionResponse,
} from '@/lib/api/chatSessions';
import { formatRelativeTime } from '@/lib/utils';
import { ApiError } from '@/lib/apiClient';

const PAGE_SIZE = 5;

interface SessionListCardProps {
  currentSessionId: string | null;
  onSelect: (sessionId: string) => void;
  onNew: () => void;
  onDeleted?: (
    session: ChatSessionSummary,
    response: DeleteChatSessionResponse,
  ) => void;
  refreshKey?: number;
  bare?: boolean;
}

export function SessionListCard({
  currentSessionId,
  onSelect,
  onNew,
  onDeleted,
  refreshKey,
  bare = false,
}: SessionListCardProps) {
  const [sessions, setSessions] = useState<ChatSessionSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [deleteTarget, setDeleteTarget] = useState<ChatSessionSummary | null>(null);
  const [deletingSessionId, setDeletingSessionId] = useState<string | null>(null);

  const fetchSessions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { items } = await listChatSessions();
      setSessions(items);
      setPage(1);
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
  const totalPages = Math.max(1, Math.ceil(allSessions.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const visible = allSessions.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const showPagination = allSessions.length > PAGE_SIZE;

  const handleConfirmDelete = useCallback(async () => {
    if (!deleteTarget) return;

    const target = deleteTarget;
    setDeletingSessionId(target.sessionId);
    setError(null);

    try {
      const response = await deleteChatSession(target.sessionId);

      setSessions((prev) => {
        if (!prev) return prev;
        return prev.filter((s) => s.sessionId !== target.sessionId);
      });
      const nextSessionCount = (sessions ?? []).filter(
        (s) => s.sessionId !== target.sessionId,
      ).length;
      const nextTotalPages = Math.max(1, Math.ceil(nextSessionCount / PAGE_SIZE));
      setPage((p) => Math.min(p, nextTotalPages));
      onDeleted?.(target, response);
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : '세션을 삭제하지 못했습니다.';
      setError(msg);
    } finally {
      setDeletingSessionId(null);
      setDeleteTarget(null);
    }
  }, [deleteTarget, onDeleted, sessions]);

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

  const deleteDialog = (
    <DeleteSessionDialog
      session={deleteTarget}
      deleting={!!deletingSessionId}
      onOpenChange={(open) => {
        if (!open && !deletingSessionId) setDeleteTarget(null);
      }}
      onConfirm={handleConfirmDelete}
    />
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
        const isDeleting = deletingSessionId === s.sessionId;

        return (
          <div
            key={s.sessionId}
            className={`flex w-full items-stretch gap-1 rounded-md border transition-colors ${
              isActive
                ? 'bg-primary/5 border-primary/30'
                : 'border-transparent hover:bg-muted/50'
            }`}
          >
            <button
              type="button"
              onClick={() => onSelect(s.sessionId)}
              disabled={isDeleting}
              className="min-w-0 flex-1 px-3 py-2 text-left disabled:pointer-events-none"
            >
              <div className="flex items-start gap-2">
                {isActive && (
                  <div className="mt-1 h-3 w-0.5 flex-shrink-0 rounded-full bg-primary" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <p className="truncate text-xs font-medium text-foreground">
                      {s.title || '제목 없음'}
                    </p>
                  </div>
                  <p className="mt-0.5 text-[10px] text-muted-foreground">
                    {formatRelativeTime(s.updatedAt)}
                  </p>
                </div>
              </div>
            </button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="my-1 mr-1 h-7 w-7 flex-shrink-0 text-muted-foreground hover:text-destructive"
              onClick={() => setDeleteTarget(s)}
              disabled={isDeleting}
              title="세션 삭제"
              aria-label={`${s.title || '제목 없음'} 세션 삭제`}
            >
              {isDeleting ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Trash2 className="h-3 w-3" />
              )}
            </Button>
          </div>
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
            <span className="ml-1 opacity-70">({allSessions.length})</span>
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
        <div className="flex items-center justify-end">{actionButtons}</div>
        {list}
        {deleteDialog}
      </div>
    );
  }

  return (
    <>
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <MessageSquare className="h-4 w-4" />
              내 세션
            </CardTitle>
            {actionButtons}
          </div>
        </CardHeader>
        <CardContent>{list}</CardContent>
      </Card>
      {deleteDialog}
    </>
  );
}

interface DeleteSessionDialogProps {
  session: ChatSessionSummary | null;
  deleting: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}

function DeleteSessionDialog({
  session,
  deleting,
  onOpenChange,
  onConfirm,
}: DeleteSessionDialogProps) {
  const title = session?.title || '제목 없음';

  return (
    <AlertDialog open={!!session} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>세션을 삭제할까요?</AlertDialogTitle>
          <AlertDialogDescription>
            &quot;{title}&quot; 세션과 연결된 채팅 기록, 시뮬레이션, 실행 결과가 삭제됩니다.
            이 작업은 되돌릴 수 없습니다.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleting}>취소</AlertDialogCancel>
          <AlertDialogAction
            disabled={deleting}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            onClick={(event) => {
              event.preventDefault();
              onConfirm();
            }}
          >
            {deleting ? '삭제 중...' : '삭제'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
