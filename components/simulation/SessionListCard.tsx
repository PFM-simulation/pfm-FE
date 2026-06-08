'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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
  Check,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  MessageSquare,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  deleteChatSession,
  listChatSessions,
  updateChatSession,
  type ChatSessionSummary,
  type DeleteChatSessionResponse,
  type UpdateChatSessionResponse,
  type ListChatSessionsResponse,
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
  onRenamed?: (
    previous: ChatSessionSummary,
    updated: UpdateChatSessionResponse,
  ) => void;
  actionsDisabled?: boolean;
  refreshKey?: number;
  bare?: boolean;
}

export function SessionListCard({
  currentSessionId,
  onSelect,
  onNew,
  onDeleted,
  onRenamed,
  actionsDisabled = false,
  refreshKey,
  bare = false,
}: SessionListCardProps) {
  const [sessions, setSessions] = useState<ChatSessionSummary[] | null>(null);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [searchTerm, setSearchTerm] = useState('');
  const [committedTitle, setCommittedTitle] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<ChatSessionSummary | null>(null);
  const [deletingSessionId, setDeletingSessionId] = useState<string | null>(null);
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [renamingSessionId, setRenamingSessionId] = useState<string | null>(null);
  const [renameError, setRenameError] = useState<{
    sessionId: string;
    message: string;
  } | null>(null);

  const loadSessions = useCallback(async (
    targetPage = 1,
    title = '',
  ): Promise<ListChatSessionsResponse | null> => {
    const trimmedTitle = title.trim();
    setLoading(true);
    setError(null);
    try {
      const params = trimmedTitle
        ? { title: trimmedTitle, page: targetPage, size: PAGE_SIZE }
        : { page: targetPage, size: PAGE_SIZE };
      const { items, page: responsePage, total: responseTotal } =
        await listChatSessions(params);
      setSessions(items);
      setPage(responsePage ?? targetPage);
      setTotal(responseTotal ?? items.length);
      return {
        items,
        page: responsePage ?? targetPage,
        size: PAGE_SIZE,
        total: responseTotal ?? items.length,
      };
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : '세션 목록을 불러오지 못했습니다.';
      setError(msg);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSessions(1, committedTitle);
  }, [loadSessions, refreshKey]);

  const visible = sessions ?? [];
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const showPagination = total > PAGE_SIZE;
  const hasCommittedSearch = committedTitle.length > 0;

  const fetchCurrentPage = useCallback(() => {
    void loadSessions(safePage, committedTitle);
  }, [committedTitle, loadSessions, safePage]);

  const handleSubmitSearch = useCallback((event?: React.FormEvent) => {
    event?.preventDefault();
    const nextTitle = searchTerm.trim();
    setSearchTerm(nextTitle);
    setCommittedTitle(nextTitle);
    void loadSessions(1, nextTitle);
  }, [loadSessions, searchTerm]);

  const handleSearchTermChange = useCallback((
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const value = event.target.value;
    setSearchTerm(value);

    if (value === '' && committedTitle) {
      setCommittedTitle('');
      void loadSessions(1, '');
    }
  }, [committedTitle, loadSessions]);

  const handleClearSearch = useCallback(() => {
    setSearchTerm('');
    if (committedTitle) {
      setCommittedTitle('');
      void loadSessions(1, '');
    }
  }, [committedTitle, loadSessions]);

  const handleConfirmDelete = useCallback(async () => {
    if (!deleteTarget) return;

    const target = deleteTarget;
    setDeletingSessionId(target.sessionId);
    setError(null);
    setRenameError(null);

    try {
      const response = await deleteChatSession(target.sessionId);
      onDeleted?.(target, response);

      const nextTotal = Math.max(0, total - 1);
      const nextTotalPages = Math.max(1, Math.ceil(nextTotal / PAGE_SIZE));
      const nextPage = Math.min(page, nextTotalPages);
      await loadSessions(nextPage, committedTitle);
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : '세션을 삭제하지 못했습니다.';
      setError(msg);
    } finally {
      setDeletingSessionId(null);
      setDeleteTarget(null);
    }
  }, [committedTitle, deleteTarget, loadSessions, onDeleted, page, total]);

  const handleStartRename = useCallback((session: ChatSessionSummary) => {
    if (actionsDisabled || deleteTarget || deletingSessionId || renamingSessionId) return;
    setEditingSessionId(session.sessionId);
    setEditingTitle(session.title || '');
    setRenameError(null);
  }, [actionsDisabled, deleteTarget, deletingSessionId, renamingSessionId]);

  const handleCancelRename = useCallback(() => {
    if (renamingSessionId) return;
    setEditingSessionId(null);
    setEditingTitle('');
    setRenameError(null);
  }, [renamingSessionId]);

  const reloadAfterRename = useCallback(async () => {
    const response = await loadSessions(safePage, committedTitle);

    if (response && response.items.length === 0 && response.total > 0 && safePage > 1) {
      await loadSessions(safePage - 1, committedTitle);
    }
  }, [committedTitle, loadSessions, safePage]);

  const handleSaveRename = useCallback(async (session: ChatSessionSummary) => {
    if (actionsDisabled || deletingSessionId || deleteTarget) return;

    const title = editingTitle.trim();
    if (!title) {
      setRenameError({
        sessionId: session.sessionId,
        message: '제목을 입력해주세요.',
      });
      return;
    }
    if (title.length > 200) {
      setRenameError({
        sessionId: session.sessionId,
        message: '제목은 200자 이하로 입력해주세요.',
      });
      return;
    }
    if (title === session.title) {
      setEditingSessionId(null);
      setEditingTitle('');
      setRenameError(null);
      return;
    }

    setRenamingSessionId(session.sessionId);
    setRenameError(null);

    try {
      const updated = await updateChatSession(session.sessionId, { title });
      setEditingSessionId(null);
      setEditingTitle('');
      onRenamed?.(session, updated);
      await reloadAfterRename();
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : '세션 제목을 변경하지 못했습니다.';
      setRenameError({
        sessionId: session.sessionId,
        message: msg,
      });
    } finally {
      setRenamingSessionId(null);
    }
  }, [
    actionsDisabled,
    deleteTarget,
    deletingSessionId,
    editingTitle,
    onRenamed,
    reloadAfterRename,
  ]);

  const actionButtons = (
    <div className="flex items-center gap-1">
      <Button
        variant="ghost"
        size="icon"
        className="h-6 w-6"
        onClick={fetchCurrentPage}
        disabled={loading || actionsDisabled}
        title="새로고침"
      >
        <RotateCcw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="h-6 w-6"
        onClick={onNew}
        disabled={actionsDisabled}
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

  const searchForm = (
    <form className="relative" onSubmit={handleSubmitSearch}>
      <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={searchTerm}
        onChange={handleSearchTermChange}
        placeholder="세션 제목 검색"
        className="h-8 pl-7 pr-16 text-xs"
        aria-label="세션 제목 검색"
      />
      <div className="absolute right-1 top-1/2 flex -translate-y-1/2 items-center gap-0.5">
        {searchTerm && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-6 w-6"
            onClick={handleClearSearch}
            title="검색 초기화"
          >
            <X className="h-3 w-3" />
          </Button>
        )}
        <Button
          type="submit"
          variant="ghost"
          size="icon"
          className="h-6 w-6"
          disabled={loading || actionsDisabled}
          title="검색"
        >
          <Search className="h-3 w-3" />
        </Button>
      </div>
    </form>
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
          {hasCommittedSearch
            ? '검색 결과가 없습니다.'
            : '아직 세션이 없습니다. 아래에서 첫 메시지를 보내보세요.'}
        </p>
      )}

      {visible.map((s) => {
        const isActive = s.sessionId === currentSessionId;
        const isDeleting = deletingSessionId === s.sessionId;
        const isEditing = editingSessionId === s.sessionId;
        const isRenaming = renamingSessionId === s.sessionId;
        const rowPending = actionsDisabled || isDeleting || isRenaming;
        const disableRowSelect = rowPending || isEditing;
        const disableRename = rowPending || !!deleteTarget || !!deletingSessionId || !!renamingSessionId;
        const disableDelete = rowPending || isEditing || !!renamingSessionId;
        const rowError = renameError?.sessionId === s.sessionId
          ? renameError.message
          : null;

        return (
          <div key={s.sessionId} className="space-y-1">
            <div
              className={`flex w-full items-stretch gap-1 rounded-md border transition-colors ${
                isActive
                  ? 'bg-primary/5 border-primary/30'
                  : 'border-transparent hover:bg-muted/50'
              }`}
            >
              {isEditing ? (
                <div className="min-w-0 flex-1 px-3 py-2 text-left">
                  <div className="flex items-start gap-2">
                    {isActive && (
                      <div className="mt-1 h-3 w-0.5 flex-shrink-0 rounded-full bg-primary" />
                    )}
                    <div className="min-w-0 flex-1">
                      <Input
                        autoFocus
                        value={editingTitle}
                        onChange={(event) => setEditingTitle(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') {
                            event.preventDefault();
                            void handleSaveRename(s);
                          }
                          if (event.key === 'Escape') {
                            event.preventDefault();
                            handleCancelRename();
                          }
                        }}
                        className="h-7 text-xs"
                        maxLength={220}
                        aria-label={`${s.title || '제목 없음'} 세션 제목 변경`}
                        disabled={isRenaming}
                      />
                      <p className="mt-0.5 text-[10px] text-muted-foreground">
                        {formatRelativeTime(s.updatedAt)}
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => onSelect(s.sessionId)}
                  disabled={disableRowSelect}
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
              )}
              <div className="my-1 mr-1 grid w-[5.75rem] flex-shrink-0 grid-cols-3 gap-0.5">
                {isEditing ? (
                  <>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-muted-foreground hover:text-primary"
                      onClick={() => void handleSaveRename(s)}
                      disabled={isRenaming || actionsDisabled || isDeleting}
                      title="제목 저장"
                      aria-label={`${s.title || '제목 없음'} 제목 저장`}
                    >
                      {isRenaming ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Check className="h-3 w-3" />
                      )}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-muted-foreground"
                      onClick={handleCancelRename}
                      disabled={isRenaming}
                      title="제목 변경 취소"
                      aria-label={`${s.title || '제목 없음'} 제목 변경 취소`}
                    >
                      <X className="h-3 w-3" />
                    </Button>
                  </>
                ) : (
                  <>
                    <span aria-hidden="true" />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-muted-foreground hover:text-primary"
                      onClick={() => handleStartRename(s)}
                      disabled={disableRename}
                      title="세션 이름 변경"
                      aria-label={`${s.title || '제목 없음'} 세션 이름 변경`}
                    >
                      <Pencil className="h-3 w-3" />
                    </Button>
                  </>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-muted-foreground hover:text-destructive"
                  onClick={() => setDeleteTarget(s)}
                  disabled={disableDelete}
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
            </div>
            {rowError && (
              <p role="alert" className="px-3 text-[10px] text-destructive">
                {rowError}
              </p>
            )}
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
            onClick={() => void loadSessions(Math.max(1, safePage - 1), committedTitle)}
            title="이전"
          >
            <ChevronLeft className="h-3 w-3" />
          </Button>
          <span className="text-[10px] text-muted-foreground">
            {safePage} / {totalPages}
            <span className="ml-1 opacity-70">({total})</span>
          </span>
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6"
            disabled={safePage >= totalPages}
            onClick={() => void loadSessions(Math.min(totalPages, safePage + 1), committedTitle)}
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
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">{searchForm}</div>
          {actionButtons}
        </div>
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
        <CardContent className="space-y-2">
          {searchForm}
          {list}
        </CardContent>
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
