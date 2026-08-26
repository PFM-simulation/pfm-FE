'use client';

import { AlertCircle, Check, ChevronLeft, ChevronRight, Loader2, Pencil, Trash2, X } from 'lucide-react';
import { useEffect, useId, useState, type ComponentProps } from 'react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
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
import type {
  ChatSessionDeletionType,
  ChatSessionSummary,
} from '@/lib/api/chatSessions';
import { formatRelativeTime } from '@/lib/utils';
import { SessionDeletionTypeSelector } from './SessionDeletionTypeSelector';

const HARD_DELETE_CONFIRMATION_TEXT = '영구 삭제';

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
  onOpenChange: (open: boolean) => void;
  onConfirm: (deletionType: ChatSessionDeletionType) => void;
  onCloseAutoFocus?: ComponentProps<typeof AlertDialogContent>['onCloseAutoFocus'];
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
    <div className="min-w-0 flex-1 px-3 py-2.5 text-left">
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
            className="h-9 border-[var(--pfm-border,#e2e8f0)] text-sm [@media(pointer:coarse)]:h-11"
            maxLength={200}
            aria-label={`${sessionTitle} 세션 제목 변경`}
            disabled={disabled}
          />
          <p className="mt-1 text-xs text-[var(--pfm-text-muted,#64748b)]">
            {formatRelativeTime(session.updatedAt)}
          </p>
        </div>
      </div>
    </div>
  );
}

export function SessionDeleteDialog({
  session,
  onOpenChange,
  onConfirm,
  onCloseAutoFocus,
}: DeleteSessionDialogProps) {
  const { t } = useOptionalLanguage();
  const deletionTypeId = useId();
  const confirmationInputId = useId();
  const [deletionType, setDeletionType] =
    useState<ChatSessionDeletionType>('soft');
  const [confirmationValue, setConfirmationValue] = useState('');
  const title = session?.title || '제목 없음';
  const isHardDelete = deletionType === 'hard';
  const canConfirm = !isHardDelete
    || confirmationValue === HARD_DELETE_CONFIRMATION_TEXT;

  useEffect(() => {
    setDeletionType('soft');
    setConfirmationValue('');
  }, [session?.sessionId]);

  return (
    <AlertDialog open={!!session} onOpenChange={onOpenChange}>
      <AlertDialogContent onCloseAutoFocus={onCloseAutoFocus}>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('simulation2.sidebar.sessionDeleteTitle')}</AlertDialogTitle>
          <AlertDialogDescription>
            &quot;{title}&quot; {t('simulation2.sidebar.sessionDeleteDescription')}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <SessionDeletionTypeSelector
          idPrefix={deletionTypeId}
          value={deletionType}
          onChange={(nextDeletionType) => {
            setDeletionType(nextDeletionType);
            setConfirmationValue('');
          }}
        />
        {isHardDelete && (
          <div>
            <label htmlFor={confirmationInputId} className="text-sm font-medium">
              {t('simulation2.sidebar.hardDeleteConfirmInputLabel')}
            </label>
            <Input
              id={confirmationInputId}
              autoFocus
              className="mt-2 h-10 [@media(pointer:coarse)]:h-11"
              value={confirmationValue}
              autoComplete="off"
              placeholder={HARD_DELETE_CONFIRMATION_TEXT}
              aria-describedby={`${confirmationInputId}-help`}
              onChange={event => setConfirmationValue(event.target.value)}
            />
            <p
              id={`${confirmationInputId}-help`}
              className="mt-2 text-xs text-[var(--pfm-text-muted,#64748b)]"
            >
              {t('simulation2.sidebar.hardDeleteConfirmInputHelp')}
            </p>
          </div>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel className="[@media(pointer:coarse)]:min-h-11">
            {t('simulation2.sidebar.deleteCancel')}
          </AlertDialogCancel>
          <AlertDialogAction
            className={`${isHardDelete
              ? 'bg-destructive text-destructive-foreground hover:bg-destructive/90'
              : ''} [@media(pointer:coarse)]:min-h-11`}
            disabled={!canConfirm}
            onClick={() => onConfirm(deletionType)}
          >
            {isHardDelete
              ? t('simulation2.sidebar.hardDeleteAction')
              : t('simulation2.sidebar.softDeleteAction')}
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
    <div className="space-y-2 text-[var(--pfm-text,#0f172a)]">
      {error && (
        <Alert variant="destructive" className="py-2">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription className="text-[13px]">{error}</AlertDescription>
        </Alert>
      )}

      {loading && !sessions && (
        <div className="flex items-center justify-center py-4">
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground motion-reduce:animate-none" />
        </div>
      )}

      {!loading && sessions && sessions.length === 0 && (
        <p className="py-3 text-[13px] text-[var(--pfm-text-muted,#64748b)]">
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
              className={`flex w-full items-stretch gap-1 rounded-[var(--pfm-radius-control,0.5rem)] border transition-colors ${
                isActive
                  ? 'border-[var(--pfm-primary,#1d4ed8)] bg-[var(--pfm-primary-soft,#eff6ff)]'
                  : 'border-transparent hover:bg-[var(--pfm-surface-subtle,#f8fafc)]'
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
                  className="min-h-11 min-w-0 flex-1 px-3 py-2.5 text-left disabled:pointer-events-none"
                >
                  <div className="flex items-start gap-2">
                    {isActive && (
                      <div className="mt-1 h-3 w-0.5 flex-shrink-0 rounded-full bg-primary" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-[13px] font-medium text-[var(--pfm-text,#0f172a)]">
                          {title}
                        </p>
                      </div>
                      <p className="mt-1 text-xs text-[var(--pfm-text-muted,#64748b)]">
                        {formatRelativeTime(session.updatedAt)}
                      </p>
                    </div>
                  </div>
                </button>
              )}
              <div className="my-1 mr-1 grid flex-shrink-0 grid-cols-3 gap-0.5">
                {isEditing ? (
                  <>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-9 w-9 text-[var(--pfm-text-muted,#64748b)] hover:text-[var(--pfm-primary,#1d4ed8)] [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
                      onClick={() => onSaveRename(session)}
                      disabled={isRenaming || actionsDisabled || isDeleting}
                      title="제목 저장"
                      aria-label={`${title} 제목 저장`}
                    >
                      {isRenaming ? (
                        <Loader2 className="h-3 w-3 animate-spin motion-reduce:animate-none" />
                      ) : (
                        <Check className="h-3 w-3" />
                      )}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-9 w-9 text-[var(--pfm-text-muted,#64748b)] [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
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
                      className="h-9 w-9 text-[var(--pfm-text-muted,#64748b)] hover:text-[var(--pfm-primary,#1d4ed8)] [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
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
                  className="h-9 w-9 text-[var(--pfm-text-muted,#64748b)] hover:text-destructive [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
                  onClick={() => onDeleteTargetChange(session)}
                  disabled={disableDelete}
                  title="세션 삭제"
                  aria-label={`${title} 세션 삭제`}
                >
                  {isDeleting ? (
                    <Loader2 className="h-3 w-3 animate-spin motion-reduce:animate-none" />
                  ) : (
                    <Trash2 className="h-3 w-3" />
                  )}
                </Button>
              </div>
            </div>
            {rowError && (
              <p role="alert" className="px-3 text-xs text-destructive">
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
            className="h-9 w-9 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
            disabled={safePage <= 1}
            onClick={() => onGoToPage(Math.max(1, safePage - 1))}
            title="이전"
          >
            <ChevronLeft className="h-3 w-3" />
          </Button>
          <span className="text-xs text-[var(--pfm-text-muted,#64748b)]">
            {safePage} / {totalPages}
            <span className="ml-1 opacity-70">({total})</span>
          </span>
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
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
