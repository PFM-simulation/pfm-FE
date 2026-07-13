'use client';

import { AlertCircle, Check, ChevronLeft, ChevronRight, Loader2, Pencil, Trash2, X } from 'lucide-react';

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
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { ChatSessionSummary } from '@/lib/api/chatSessions';
import { formatRelativeTime } from '@/lib/utils';

interface RenameError {
  sessionId: string;
  message: string;
}

interface SessionRenameFormProps {
  session: ChatSessionSummary;
  isActive: boolean;
  title: string;
  disabled: boolean;
  onTitleChange: (value: string) => void;
  onSave: (session: ChatSessionSummary) => void;
  onCancel: () => void;
}

interface SessionListViewProps {
  sessions: ChatSessionSummary[] | null;
  visible: ChatSessionSummary[];
  total: number;
  error: string | null;
  loading: boolean;
  safePage: number;
  totalPages: number;
  showPagination: boolean;
  hasCommittedSearch: boolean;
  currentSessionId: string | null;
  actionsDisabled: boolean;
  deleteTarget: ChatSessionSummary | null;
  editingSessionId: string | null;
  editingTitle: string;
  deletingSessionId: string | null;
  renamingSessionId: string | null;
  renameError: RenameError | null;
  onSelect: (sessionId: string) => void;
  onStartRename: (session: ChatSessionSummary) => void;
  onCancelRename: () => void;
  onSaveRename: (session: ChatSessionSummary) => void;
  onEditingTitleChange: (value: string) => void;
  onDeleteTargetChange: (session: ChatSessionSummary | null) => void;
  onGoToPage: (page: number) => void;
}

interface DeleteSessionDialogProps {
  session: ChatSessionSummary | null;
  deleting: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}

function getSessionTitle(session: ChatSessionSummary) {
  return session.title || '제목 없음';
}

export function SessionRenameForm({
  session,
  isActive,
  title,
  disabled,
  onTitleChange,
  onSave,
  onCancel,
}: SessionRenameFormProps) {
  const sessionTitle = getSessionTitle(session);

  return (
    <div className="min-w-0 flex-1 px-3 py-2 text-left">
      <div className="flex items-start gap-2">
        {isActive && (
          <div className="mt-1 h-3 w-0.5 flex-shrink-0 rounded-full bg-primary" />
        )}
        <div className="min-w-0 flex-1">
          <Input
            autoFocus
            value={title}
            onChange={(event) => onTitleChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                onSave(session);
              }
              if (event.key === 'Escape') {
                event.preventDefault();
                onCancel();
              }
            }}
            className="h-7 text-xs"
            maxLength={200}
            aria-label={`${sessionTitle} 세션 제목 변경`}
            disabled={disabled}
          />
          <p className="mt-0.5 text-[10px] text-muted-foreground">
            {formatRelativeTime(session.updatedAt)}
          </p>
        </div>
      </div>
    </div>
  );
}

export function SessionDeleteDialog({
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

export function SessionListView({
  sessions,
  visible,
  total,
  error,
  loading,
  safePage,
  totalPages,
  showPagination,
  hasCommittedSearch,
  currentSessionId,
  actionsDisabled,
  deleteTarget,
  editingSessionId,
  editingTitle,
  deletingSessionId,
  renamingSessionId,
  renameError,
  onSelect,
  onStartRename,
  onCancelRename,
  onSaveRename,
  onEditingTitleChange,
  onDeleteTargetChange,
  onGoToPage,
}: SessionListViewProps) {
  return (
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

      {visible.map((session) => {
        const isActive = session.sessionId === currentSessionId;
        const isDeleting = deletingSessionId === session.sessionId;
        const isEditing = editingSessionId === session.sessionId;
        const isRenaming = renamingSessionId === session.sessionId;
        const rowPending = actionsDisabled || isDeleting || isRenaming;
        const disableRowSelect = rowPending || isEditing;
        const disableRename = rowPending || !!deleteTarget || !!deletingSessionId || !!renamingSessionId;
        const disableDelete = rowPending || isEditing || !!renamingSessionId;
        const rowError = renameError?.sessionId === session.sessionId
          ? renameError.message
          : null;
        const title = getSessionTitle(session);

        return (
          <div key={session.sessionId} className="space-y-1">
            <div
              className={`flex w-full items-stretch gap-1 rounded-md border transition-colors ${
                isActive
                  ? 'bg-primary/5 border-primary/30'
                  : 'border-transparent hover:bg-muted/50'
              }`}
            >
              {isEditing ? (
                <SessionRenameForm
                  session={session}
                  isActive={isActive}
                  title={editingTitle}
                  disabled={isRenaming}
                  onTitleChange={onEditingTitleChange}
                  onSave={onSaveRename}
                  onCancel={onCancelRename}
                />
              ) : (
                <button
                  type="button"
                  onClick={() => onSelect(session.sessionId)}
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
                          {title}
                        </p>
                      </div>
                      <p className="mt-0.5 text-[10px] text-muted-foreground">
                        {formatRelativeTime(session.updatedAt)}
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
                      onClick={() => onSaveRename(session)}
                      disabled={isRenaming || actionsDisabled || isDeleting}
                      title="제목 저장"
                      aria-label={`${title} 제목 저장`}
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
                      onClick={onCancelRename}
                      disabled={isRenaming}
                      title="제목 변경 취소"
                      aria-label={`${title} 제목 변경 취소`}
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
                      onClick={() => onStartRename(session)}
                      disabled={disableRename}
                      title="세션 이름 변경"
                      aria-label={`${title} 세션 이름 변경`}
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
                  onClick={() => onDeleteTargetChange(session)}
                  disabled={disableDelete}
                  title="세션 삭제"
                  aria-label={`${title} 세션 삭제`}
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
            onClick={() => onGoToPage(Math.max(1, safePage - 1))}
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
            onClick={() => onGoToPage(Math.min(totalPages, safePage + 1))}
            title="다음"
          >
            <ChevronRight className="h-3 w-3" />
          </Button>
        </div>
      )}
    </div>
  );
}
