'use client';

import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Loader2,
  LockKeyhole,
  Trash2,
} from 'lucide-react';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from 'react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import type {
  ChatSessionDeletionType,
  ChatSessionSummary,
} from '@/lib/api/chatSessions';
import { formatRelativeTime } from '@/lib/utils';
import { SessionDeletionTypeSelector } from './SessionDeletionTypeSelector';
import {
  useBulkChatSessionDeletion,
  type BulkChatSessionDeleteResult,
} from './useBulkChatSessionDeletion';

const HARD_DELETE_CONFIRMATION_TEXT = '영구 삭제';

interface BulkSessionDeleteDialogProps {
  open: boolean;
  currentSessionId: string | null;
  lockedSessionIds: ReadonlySet<string>;
  returnFocusRef: RefObject<HTMLButtonElement>;
  fallbackFocusRef: RefObject<HTMLButtonElement>;
  onOpenChange: (open: boolean) => void;
  onDeleteStarted: (sessions: readonly ChatSessionSummary[]) => void;
  onDeleteCompleted: (result: BulkChatSessionDeleteResult) => void;
}

type DialogStep = 'select' | 'confirm';

function getSessionTitle(
  session: ChatSessionSummary,
  untitledLabel: string,
): string {
  return session.title.trim() || untitledLabel;
}

function getShortSessionId(sessionId: string): string {
  return sessionId.length > 12 ? `${sessionId.slice(0, 8)}…` : sessionId;
}

/**
 * 세션 다중 선택과 파괴적 작업의 2단계 확인 UI를 소유한다.
 * 실제 목록/삭제 request lifecycle은 전용 feature hook에 위임한다.
 */
export function BulkSessionDeleteDialog({
  open,
  currentSessionId,
  lockedSessionIds,
  returnFocusRef,
  fallbackFocusRef,
  onOpenChange,
  onDeleteStarted,
  onDeleteCompleted,
}: BulkSessionDeleteDialogProps) {
  const { language, t } = useOptionalLanguage();
  const {
    sessions,
    total,
    page,
    requestedPage,
    totalPages,
    loading,
    loadError,
    isDeleting,
    deletingSessionId,
    completedDeleteCount,
    totalDeleteCount,
    loadPage,
    deleteSessions,
    reset,
  } = useBulkChatSessionDeletion();
  const [step, setStep] = useState<DialogStep>('select');
  const [selectedSessions, setSelectedSessions] = useState<
    Map<string, ChatSessionSummary>
  >(() => new Map());
  const [confirmationValue, setConfirmationValue] = useState('');
  const [deletionType, setDeletionType] =
    useState<ChatSessionDeletionType>('soft');
  const [isConfirming, setIsConfirming] = useState(false);
  const [deleteResult, setDeleteResult] =
    useState<BulkChatSessionDeleteResult | null>(null);
  const shouldRestoreFocusRef = useRef(false);
  const confirmInFlightRef = useRef(false);

  useEffect(() => {
    if (!open) {
      reset();
      return;
    }

    shouldRestoreFocusRef.current = false;
    confirmInFlightRef.current = false;
    setStep('select');
    setSelectedSessions(new Map());
    setConfirmationValue('');
    setDeletionType('soft');
    setIsConfirming(false);
    setDeleteResult(null);
    void loadPage(1);
  }, [loadPage, open, reset]);

  useEffect(() => {
    if (
      confirmInFlightRef.current
      || isDeleting
      || selectedSessions.size === 0
    ) return;

    const next = new Map(selectedSessions);
    selectedSessions.forEach((_, sessionId) => {
      if (lockedSessionIds.has(sessionId)) next.delete(sessionId);
    });
    if (next.size === selectedSessions.size) return;

    setSelectedSessions(next);
    setConfirmationValue('');
    setDeleteResult(null);
    if (next.size === 0) setStep('select');
  }, [isDeleting, lockedSessionIds, selectedSessions]);

  const pageSessions = useMemo(() => sessions ?? [], [sessions]);
  const selectablePageSessions = useMemo(
    () => pageSessions.filter(
      session => !lockedSessionIds.has(session.sessionId),
    ),
    [lockedSessionIds, pageSessions],
  );
  const selectedPageCount = selectablePageSessions.filter(
    session => selectedSessions.has(session.sessionId),
  ).length;
  const isEntirePageSelected = selectablePageSessions.length > 0
    && selectedPageCount === selectablePageSessions.length;
  const isPageSelectionIndeterminate = selectedPageCount > 0
    && !isEntirePageSelected;
  const orderedSelectedSessions = useMemo(() => {
    const selected = Array.from(selectedSessions.values());
    if (!currentSessionId) return selected;

    const currentSession = selected.find(
      session => session.sessionId === currentSessionId,
    );
    if (!currentSession) return selected;
    return [
      ...selected.filter(session => session.sessionId !== currentSessionId),
      currentSession,
    ];
  }, [currentSessionId, selectedSessions]);
  const hasLockedSelectedSession = useMemo(
    () => Array.from(selectedSessions.keys()).some(
      sessionId => lockedSessionIds.has(sessionId),
    ),
    [lockedSessionIds, selectedSessions],
  );
  const isDeleteInteractionLocked = isDeleting || isConfirming;
  const failedMessageBySessionId = useMemo(
    () => new Map(
      deleteResult?.failed.map(item => [
        item.session.sessionId,
        item.message,
      ]) ?? [],
    ),
    [deleteResult],
  );

  const closeDialog = () => {
    if (isDeleteInteractionLocked || confirmInFlightRef.current) return;
    shouldRestoreFocusRef.current = true;
    onOpenChange(false);
  };
  const handleCloseAutoFocus = (event: Event) => {
    if (!shouldRestoreFocusRef.current) {
      event.preventDefault();
      return;
    }
    shouldRestoreFocusRef.current = false;
    const returnTarget = returnFocusRef.current;
    if (returnTarget?.isConnected && !returnTarget.disabled) {
      event.preventDefault();
      returnTarget.focus();
      return;
    }
    const fallbackTarget = fallbackFocusRef.current;
    if (fallbackTarget?.isConnected && !fallbackTarget.disabled) {
      event.preventDefault();
      fallbackTarget.focus();
    }
  };
  const toggleSession = (
    session: ChatSessionSummary,
    selected: boolean,
  ) => {
    if (lockedSessionIds.has(session.sessionId) || isDeleting || loading) return;
    setDeleteResult(null);
    setSelectedSessions(current => {
      const next = new Map(current);
      if (selected) next.set(session.sessionId, session);
      else next.delete(session.sessionId);
      return next;
    });
  };
  const toggleCurrentPage = (selected: boolean) => {
    if (isDeleting) return;
    setDeleteResult(null);
    setSelectedSessions(current => {
      const next = new Map(current);
      selectablePageSessions.forEach(session => {
        if (selected) next.set(session.sessionId, session);
        else next.delete(session.sessionId);
      });
      return next;
    });
  };
  const showConfirmation = () => {
    if (selectedSessions.size === 0 || hasLockedSelectedSession) return;
    shouldRestoreFocusRef.current = false;
    setConfirmationValue('');
    setDeleteResult(null);
    setStep('confirm');
  };
  const returnToSelection = () => {
    if (isDeleteInteractionLocked || confirmInFlightRef.current) return;
    shouldRestoreFocusRef.current = false;
    setConfirmationValue('');
    setStep('select');
  };
  const confirmDelete = async () => {
    if (
      confirmInFlightRef.current
      || isDeleteInteractionLocked
      || hasLockedSelectedSession
      || orderedSelectedSessions.length === 0
      || (
        deletionType === 'hard'
        && confirmationValue !== HARD_DELETE_CONFIRMATION_TEXT
      )
    ) return;

    const targets = orderedSelectedSessions;
    confirmInFlightRef.current = true;
    setIsConfirming(true);
    try {
      onDeleteStarted(targets);
      const result = await deleteSessions(targets, deletionType);
      onDeleteCompleted(result);

      if (result.failed.length === 0) {
        confirmInFlightRef.current = false;
        setIsConfirming(false);
        closeDialog();
        return;
      }

      setSelectedSessions(new Map(
        result.failed.map(item => [item.session.sessionId, item.session]),
      ));
      setDeleteResult(result);
      setConfirmationValue('');
    } finally {
      confirmInFlightRef.current = false;
      setIsConfirming(false);
    }
  };

  const selectedCountLabel = language === 'ko'
    ? `${selectedSessions.size.toLocaleString()}개 선택`
    : `${selectedSessions.size.toLocaleString()} selected`;
  const progressLabel = language === 'ko'
    ? `${completedDeleteCount.toLocaleString()} / ${totalDeleteCount.toLocaleString()}개 ${
      deletionType === 'soft' ? '목록에서 삭제 중' : '영구 삭제 중'
    }`
    : `${deletionType === 'soft' ? 'Removing' : 'Permanently deleting'} ${
      completedDeleteCount.toLocaleString()
    } / ${totalDeleteCount.toLocaleString()}`;
  const untitledLabel = t('simulation2.sidebar.untitledSession');

  return (
    <>
      <Dialog
        open={open && step === 'select'}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) closeDialog();
        }}
      >
        <DialogContent
          className="flex max-h-[min(44rem,calc(100vh-2rem))] max-w-2xl flex-col gap-0 overflow-hidden p-0"
          onCloseAutoFocus={handleCloseAutoFocus}
        >
          <DialogHeader className="border-b border-[var(--pfm-border,#e2e8f0)] px-6 py-5 pr-12">
            <DialogTitle>{t('simulation2.sidebar.bulkDeleteTitle')}</DialogTitle>
            <DialogDescription>
              {t('simulation2.sidebar.bulkDeleteDescription')}
            </DialogDescription>
          </DialogHeader>

          <div className="flex min-h-0 flex-1 flex-col px-6 py-4">
            {loadError && (
              <Alert variant="destructive" className="mb-3">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription className="flex items-center justify-between gap-3">
                  <span>{loadError}</span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="shrink-0 [@media(pointer:coarse)]:min-h-11"
                    onClick={() => void loadPage(requestedPage)}
                  >
                    {t('simulation2.sidebar.bulkDeleteRetry')}
                  </Button>
                </AlertDescription>
              </Alert>
            )}

            <div className="mb-3 flex min-h-10 items-center justify-between gap-3 border-b border-[var(--pfm-border,#e2e8f0)] pb-3">
              <label className="flex min-w-0 items-center gap-2 text-sm font-medium">
                <Checkbox
                  checked={isPageSelectionIndeterminate ? 'indeterminate' : isEntirePageSelected}
                  disabled={selectablePageSessions.length === 0 || loading}
                  onCheckedChange={checked => toggleCurrentPage(checked === true)}
                  aria-label={t('simulation2.sidebar.bulkDeleteSelectPage')}
                />
                <span className="truncate">{t('simulation2.sidebar.bulkDeleteSelectPage')}</span>
              </label>
              <span className="shrink-0 text-xs font-medium text-[var(--pfm-primary,#1d4ed8)]" aria-live="polite">
                {selectedCountLabel}
              </span>
            </div>

            <div className="min-h-64 flex-1 overflow-y-auto border-y border-[var(--pfm-border,#e2e8f0)]">
              {loading && sessions === null ? (
                <div
                  className="flex min-h-64 items-center justify-center"
                  role="status"
                  aria-live="polite"
                >
                  <Loader2
                    className="h-5 w-5 animate-spin text-[var(--pfm-text-muted,#64748b)] motion-reduce:animate-none"
                    aria-hidden="true"
                  />
                  <span className="sr-only">{t('common.loading')}</span>
                </div>
              ) : loadError && pageSessions.length === 0 ? null : pageSessions.length === 0 ? (
                <p className="px-4 py-8 text-center text-sm text-[var(--pfm-text-muted,#64748b)]">
                  {t('simulation2.sidebar.bulkDeleteEmpty')}
                </p>
              ) : (
                pageSessions.map((session) => {
                  const sessionId = `bulk-delete-session-${session.sessionId}`;
                  const isLocked = lockedSessionIds.has(session.sessionId);
                  const isSelectionDisabled = isLocked || loading;
                  const isCurrent = session.sessionId === currentSessionId;
                  const title = getSessionTitle(session, untitledLabel);
                  const lockDescriptionId = `${sessionId}-lock-description`;

                  return (
                    <label
                      key={session.sessionId}
                      htmlFor={sessionId}
                      className={`flex min-h-16 items-start gap-3 border-b border-[var(--pfm-border,#e2e8f0)] px-4 py-3 last:border-b-0 ${
                        isSelectionDisabled
                          ? 'cursor-not-allowed bg-[var(--pfm-surface-subtle,#f8fafc)] opacity-70'
                          : 'cursor-pointer hover:bg-[var(--pfm-surface-subtle,#f8fafc)]'
                      }`}
                    >
                      <Checkbox
                        id={sessionId}
                        className="mt-0.5"
                        checked={selectedSessions.has(session.sessionId)}
                        disabled={isSelectionDisabled || isDeleting}
                        onCheckedChange={checked => toggleSession(session, checked === true)}
                        aria-label={`${title} ${t('simulation2.sidebar.bulkDeleteSelectSession')}`}
                        aria-describedby={isLocked ? lockDescriptionId : undefined}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="truncate text-sm font-medium">{title}</span>
                          {isCurrent && (
                            <span className="shrink-0 text-[0.6875rem] font-medium text-[var(--pfm-primary,#1d4ed8)]">
                              {t('simulation2.sidebar.bulkDeleteCurrent')}
                            </span>
                          )}
                        </span>
                        <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--pfm-text-muted,#64748b)]">
                          <span>{formatRelativeTime(session.updatedAt)}</span>
                          <span className="font-mono">{getShortSessionId(session.sessionId)}</span>
                          {isLocked && (
                            <span
                              id={lockDescriptionId}
                              className="inline-flex items-center gap-1 text-[var(--pfm-status-warning,#a15c07)]"
                            >
                              <LockKeyhole className="h-3 w-3" />
                              {t('simulation2.sidebar.bulkDeleteLocked')}
                            </span>
                          )}
                        </span>
                      </span>
                    </label>
                  );
                })
              )}
            </div>

            <div className="mt-3 flex items-center justify-between gap-3">
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-9 w-9 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
                disabled={page <= 1 || loading}
                onClick={() => void loadPage(page - 1)}
                title={t('simulation2.sidebar.previousSessionPage')}
                aria-label={t('simulation2.sidebar.previousSessionPage')}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="text-xs text-[var(--pfm-text-muted,#64748b)]">
                {page} / {totalPages} · {total.toLocaleString()}
              </span>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-9 w-9 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
                disabled={page >= totalPages || loading}
                onClick={() => void loadPage(page + 1)}
                title={t('simulation2.sidebar.nextSessionPage')}
                aria-label={t('simulation2.sidebar.nextSessionPage')}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>

          <DialogFooter className="gap-2 border-t border-[var(--pfm-border,#e2e8f0)] px-6 py-4 sm:space-x-0">
            <Button
              type="button"
              variant="outline"
              className="[@media(pointer:coarse)]:min-h-11"
              onClick={closeDialog}
            >
              {t('simulation2.sidebar.bulkDeleteCancel')}
            </Button>
            <Button
              type="button"
              variant="destructive"
              className="[@media(pointer:coarse)]:min-h-11"
              disabled={
                selectedSessions.size === 0
                || hasLockedSelectedSession
                || loading
              }
              onClick={showConfirmation}
            >
              <Trash2 className="mr-2 h-4 w-4" />
              {t('simulation2.sidebar.bulkDeleteReview')} ({selectedSessions.size.toLocaleString()})
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={open && step === 'confirm'}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) closeDialog();
        }}
      >
        <DialogContent
          className={`flex max-h-[min(44rem,calc(100vh-2rem))] max-w-xl flex-col gap-0 overflow-hidden p-0 ${
            isDeleteInteractionLocked ? '[&>button]:hidden' : ''
          }`}
          onCloseAutoFocus={handleCloseAutoFocus}
          onEscapeKeyDown={(event) => {
            if (isDeleteInteractionLocked || confirmInFlightRef.current) {
              event.preventDefault();
            }
          }}
          onPointerDownOutside={(event) => {
            if (isDeleteInteractionLocked || confirmInFlightRef.current) {
              event.preventDefault();
            }
          }}
        >
          <DialogHeader className="border-b border-[var(--pfm-border,#e2e8f0)] px-6 py-5 pr-12">
            <DialogTitle>
              {deletionType === 'soft'
                ? t('simulation2.sidebar.bulkDeleteSoftConfirmTitle')
                : t('simulation2.sidebar.bulkDeleteConfirmTitle')}
            </DialogTitle>
            <DialogDescription>
              {deletionType === 'soft'
                ? t('simulation2.sidebar.bulkDeleteSoftConfirmDescription')
                : t('simulation2.sidebar.bulkDeleteConfirmDescription')}
            </DialogDescription>
          </DialogHeader>

          <form
            className="flex min-h-0 flex-1 flex-col"
            onSubmit={(event) => {
              event.preventDefault();
              void confirmDelete();
            }}
          >
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-4">
              {deleteResult && deleteResult.deleted.length > 0 && (
                <Alert>
                  <AlertDescription>
                    {language === 'ko'
                      ? `${deleteResult.deleted.length.toLocaleString()}개 세션을 ${
                        deleteResult.deletionType === 'soft' ? '목록에서 삭제했습니다.' : '영구 삭제했습니다.'
                      }`
                      : `${deleteResult.deleted.length.toLocaleString()} sessions ${
                        deleteResult.deletionType === 'soft' ? 'removed from the list.' : 'permanently deleted.'
                      }`}
                  </AlertDescription>
                </Alert>
              )}
              {deleteResult && deleteResult.failed.length > 0 && (
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>
                    {language === 'ko'
                      ? `${deleteResult.failed.length.toLocaleString()}개 세션을 삭제하지 못했습니다. 아래 사유를 확인한 뒤 다시 시도할 수 있습니다.`
                      : `${deleteResult.failed.length.toLocaleString()} sessions could not be deleted. Review the reasons below and retry if needed.`}
                  </AlertDescription>
                </Alert>
              )}

              <div>
                <p className="mb-2 text-sm font-semibold">
                  {t('simulation2.sidebar.bulkDeleteSelectedList')} ({selectedSessions.size.toLocaleString()})
                </p>
                <div className="max-h-56 overflow-y-auto border-y border-[var(--pfm-border,#e2e8f0)]">
                  {orderedSelectedSessions.map((session) => {
                    const title = getSessionTitle(session, untitledLabel);
                    const failureMessage = failedMessageBySessionId.get(session.sessionId);
                    return (
                      <div
                        key={session.sessionId}
                        className="border-b border-[var(--pfm-border,#e2e8f0)] px-3 py-2.5 last:border-b-0"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <span className="min-w-0 truncate text-sm font-medium">{title}</span>
                          <span className="shrink-0 font-mono text-xs text-[var(--pfm-text-muted,#64748b)]">
                            {getShortSessionId(session.sessionId)}
                          </span>
                        </div>
                        {failureMessage && (
                          <p className="mt-1 text-xs leading-5 text-[var(--pfm-status-danger,#b23b47)]" role="alert">
                            {failureMessage}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <SessionDeletionTypeSelector
                idPrefix="bulk-session-delete"
                value={deletionType}
                disabled={isDeleteInteractionLocked}
                onChange={(nextDeletionType) => {
                  setDeletionType(nextDeletionType);
                  setConfirmationValue('');
                  setDeleteResult(null);
                }}
              />

              {deletionType === 'hard' && (
                <div>
                  <label
                    htmlFor="bulk-session-delete-confirmation"
                    className="text-sm font-medium"
                  >
                    {t('simulation2.sidebar.hardDeleteConfirmInputLabel')}
                  </label>
                  <Input
                    id="bulk-session-delete-confirmation"
                    autoFocus
                    className="mt-2 h-10 [@media(pointer:coarse)]:h-11"
                    value={confirmationValue}
                    disabled={isDeleteInteractionLocked}
                    autoComplete="off"
                    placeholder={HARD_DELETE_CONFIRMATION_TEXT}
                    aria-describedby="bulk-session-delete-confirmation-help"
                    onChange={event => setConfirmationValue(event.target.value)}
                  />
                  <p
                    id="bulk-session-delete-confirmation-help"
                    className="mt-2 text-xs text-[var(--pfm-text-muted,#64748b)]"
                  >
                    {t('simulation2.sidebar.hardDeleteConfirmInputHelp')}
                  </p>
                </div>
              )}

              {isDeleteInteractionLocked && (
                <p
                  className="flex items-center gap-2 text-sm text-[var(--pfm-text-muted,#64748b)]"
                  role="status"
                  aria-live="polite"
                >
                  <Loader2
                    className="h-4 w-4 animate-spin motion-reduce:animate-none"
                    aria-hidden="true"
                  />
                  <span>{progressLabel}</span>
                  {deletingSessionId && (
                    <span className="truncate font-mono text-xs">
                      {getShortSessionId(deletingSessionId)}
                    </span>
                  )}
                </p>
              )}
            </div>

            <DialogFooter className="gap-2 border-t border-[var(--pfm-border,#e2e8f0)] px-6 py-4 sm:space-x-0">
              <Button
                type="button"
                variant="outline"
                className="[@media(pointer:coarse)]:min-h-11"
                disabled={isDeleteInteractionLocked}
                onClick={returnToSelection}
              >
                {t('simulation2.sidebar.bulkDeleteBack')}
              </Button>
              <Button
                type="submit"
                variant={deletionType === 'hard' ? 'destructive' : 'default'}
                className="[@media(pointer:coarse)]:min-h-11"
                disabled={
                  isDeleteInteractionLocked
                  || hasLockedSelectedSession
                  || selectedSessions.size === 0
                  || (
                    deletionType === 'hard'
                    && confirmationValue !== HARD_DELETE_CONFIRMATION_TEXT
                  )
                }
              >
                {isDeleteInteractionLocked ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin motion-reduce:animate-none" />
                ) : (
                  <Trash2 className="mr-2 h-4 w-4" />
                )}
                {deletionType === 'hard'
                  ? t('simulation2.sidebar.hardDeleteAction')
                  : t('simulation2.sidebar.softDeleteAction')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
