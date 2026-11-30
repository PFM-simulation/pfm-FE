'use client';

import { ParameterEvidenceEntry } from '@/components/simulation/evidence/ParameterEvidencePanel';
import { ReviewedReferenceControl } from '@/components/simulation/evidence/ReviewedReferenceControl';
import { ResearchEvidenceEntry } from '@/components/simulation/evidence/ResearchEvidenceEntry';
import { ResearchDraftReviewEntry } from '@/components/simulation/evidence/ResearchDraftReviewEntry';

import { AnalysisEvidenceEntry, AnalysisEvidenceReferences } from '@/components/simulation/evidence/AnalysisEvidenceEntry';

import React, { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Bot,
  Check,
  CheckCircle2,
  Loader2,
  Pencil,
  Send,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  User,
  X,
} from 'lucide-react';

import { MarkdownMessage } from '@/components/simulation/sessions/MarkdownMessage';
import { ChatOriginalImage } from '@/components/simulation/sessions/ChatOriginalImage';
import { SessionDeleteDialog } from '@/components/simulation/sessions/SessionListView';
import { useMobileWorkbenchPresentation } from '@/components/simulation/workbench/useMobileWorkbenchPresentation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import {
  ScrollArea,
  scrollScrollAreaToBottom,
} from '@/components/ui/scroll-area';
import { Textarea } from '@/components/ui/textarea';
import {
  deleteChatSession,
  saveChatMessageFeedback,
  updateChatSession,
  type ChatSessionDeletionType,
  type ChatMessageFeedbackType,
  type ChatSessionSummary,
  type DeleteChatSessionResponse,
  type UpdateChatSessionResponse,
} from '@/lib/api/chatSessions';

import { toDisplayError } from './workflowHelpers';
import { AssistantPendingText } from './AssistantPendingText';
import type { ChatMessage } from './workflowTypes';
import styles from './ChatPanel.module.css';

const CHAT_TEXTAREA_MIN_HEIGHT = 52;
const CHAT_TEXTAREA_MAX_HEIGHT = 132;
const CHAT_SESSION_TITLE_MAX_LENGTH = 200;
const CHAT_AUTO_SCROLL_THRESHOLD = 96;

interface ChatPanelProps {
  className: string;
  isActive: boolean;
  messages: ChatMessage[];
  isWorkflowActive: boolean;
  displayNickname: string;
  examplePrompts: string[];
  isMessagePending: boolean;
  isSendBlocked: boolean;
  sendBlockedReason?: string | null;
  isAwaitingAssistantResponse: boolean;
  chatSessionId: string | null;
  input: string;
  messageInputId?: string;
  onInputChange: (value: string) => void;
  currentSession: ChatSessionSummary | null;
  isBackendActionPending: boolean;
  onDeleteSessionStarted: (session: ChatSessionSummary) => void;
  onDeleteSessionFailed: (session: ChatSessionSummary) => void;
  onDeletedSession: (
    session: ChatSessionSummary,
    response: DeleteChatSessionResponse,
  ) => void;
  onRenamedSession: (
    previous: ChatSessionSummary,
    updated: UpdateChatSessionResponse,
  ) => void;
  onSendMessage: (messageContent?: string) => void | Promise<void>;
  onRestoreFailedMessage: (message: ChatMessage) => void;
  canRateAssistantMessages: boolean;
}

function getCssPixelValue(value: string): number {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function resizeChatTextarea(textarea: HTMLTextAreaElement) {
  textarea.style.height = 'auto';

  const style = window.getComputedStyle(textarea);
  const lineHeight = getCssPixelValue(style.lineHeight) || 20;
  const verticalPadding = getCssPixelValue(style.paddingTop) + getCssPixelValue(style.paddingBottom);
  const verticalBorder = getCssPixelValue(style.borderTopWidth) + getCssPixelValue(style.borderBottomWidth);
  const minHeight = getCssPixelValue(style.minHeight) || CHAT_TEXTAREA_MIN_HEIGHT;
  const maxHeight = Math.max(
    getCssPixelValue(style.maxHeight) || CHAT_TEXTAREA_MAX_HEIGHT,
    minHeight,
    lineHeight + verticalPadding + verticalBorder,
  );
  const nextHeight = Math.min(Math.max(textarea.scrollHeight + verticalBorder, minHeight), maxHeight);

  textarea.style.height = `${nextHeight}px`;
  textarea.style.overflowY = textarea.scrollHeight > maxHeight ? 'auto' : 'hidden';
}

/** A completed desktop action can hide its header after the viewport switches to mobile. */
function restoreChatHeaderActionFocus(button: HTMLButtonElement | null) {
  if (button && !button.disabled && button.getClientRects().length > 0) {
    button.focus({ preventScroll: true });
    return;
  }
  button?.closest('[data-workbench-chat-panel]')
    ?.querySelector<HTMLTextAreaElement>('textarea')?.focus({ preventScroll: true });
}

function toStableKeyPart(value: unknown): string {
  if (typeof value === 'string' && value) return value.slice(0, 80);
  if (value === null || value === undefined) return 'none';
  const serialized = JSON.stringify(value);
  return (typeof serialized === 'string' ? serialized : String(value)).slice(0, 80);
}

function toStableTimestampKey(value: Date | string | null | undefined): string {
  if (value instanceof Date) {
    const time = value.getTime();
    return Number.isFinite(time) ? value.toISOString() : 'invalid-date';
  }
  return typeof value === 'string' && value ? value : 'no-timestamp';
}

function getChatMessageKey(message: ChatMessage): string {
  if (message.id) return message.id;
  if (message.clientId) return message.clientId;

  return [
    message.role,
    toStableTimestampKey(message.timestamp),
    toStableKeyPart(message.content),
  ].join(':');
}

function getMessageText(message: ChatMessage): string {
  return typeof message.content === 'string'
    ? message.content
    : message.content
      ? JSON.stringify(message.content)
      : '';
}

function getSessionTitle(session: ChatSessionSummary | null, t: (key: string) => string) {
  return session?.title?.trim() || t('simulation2.chat.defaultSessionTitle');
}

function ChatPanelHeader({
  currentSession,
  isBackendActionPending,
  onDeleteSessionStarted,
  onDeleteSessionFailed,
  onDeletedSession,
  onRenamedSession,
}: {
  currentSession: ChatSessionSummary | null;
  isBackendActionPending: boolean;
  onDeleteSessionStarted: (session: ChatSessionSummary) => void;
  onDeleteSessionFailed: (session: ChatSessionSummary) => void;
  onDeletedSession: (
    session: ChatSessionSummary,
    response: DeleteChatSessionResponse,
  ) => void;
  onRenamedSession: (
    previous: ChatSessionSummary,
    updated: UpdateChatSessionResponse,
  ) => void;
}) {
  const { t } = useOptionalLanguage();
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [titleInput, setTitleInput] = useState('');
  const [pendingAction, setPendingAction] = useState<'rename' | 'delete' | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ChatSessionSummary | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const titleErrorId = useId();
  const editTitleButtonRef = useRef<HTMLButtonElement | null>(null);
  const deleteSessionButtonRef = useRef<HTMLButtonElement | null>(null);
  const sessionTitle = getSessionTitle(currentSession, t);
  const actionsDisabled = isBackendActionPending || pendingAction !== null || !currentSession;

  useEffect(() => {
    if (!isEditingTitle) {
      setTitleInput(currentSession?.title ?? '');
    }
    setErrorMessage(null);
  }, [currentSession?.sessionId, currentSession?.title, isEditingTitle]);

  const startTitleEdit = () => {
    if (!currentSession || actionsDisabled) return;
    setTitleInput(currentSession.title ?? '');
    setErrorMessage(null);
    setIsEditingTitle(true);
  };

  const closeTitleEdit = () => {
    setIsEditingTitle(false);
    requestAnimationFrame(() => restoreChatHeaderActionFocus(editTitleButtonRef.current));
  };

  const cancelTitleEdit = () => {
    if (pendingAction === 'rename') return;
    closeTitleEdit();
    setTitleInput(currentSession?.title ?? '');
    setErrorMessage(null);
  };

  const saveTitleEdit = async (event?: FormEvent) => {
    event?.preventDefault();
    if (!currentSession || pendingAction === 'rename') return;

    const nextTitle = titleInput.trim();
    if (!nextTitle) {
      setErrorMessage(t('simulation2.chat.titleRequired'));
      return;
    }
    if (nextTitle.length > CHAT_SESSION_TITLE_MAX_LENGTH) {
      setErrorMessage(`${t('simulation2.chat.titleTooLongPrefix')} ${CHAT_SESSION_TITLE_MAX_LENGTH}${t('simulation2.chat.titleTooLongSuffix')}`);
      return;
    }
    if (nextTitle === currentSession.title) {
      closeTitleEdit();
      setErrorMessage(null);
      return;
    }

    setPendingAction('rename');
    setErrorMessage(null);
    try {
      const updated = await updateChatSession(currentSession.sessionId, { title: nextTitle });
      onRenamedSession(currentSession, updated);
      closeTitleEdit();
    } catch (error) {
      setErrorMessage(toDisplayError(error).message);
    } finally {
      setPendingAction(null);
    }
  };

  const confirmDeleteSession = async (
    deletionType: ChatSessionDeletionType,
  ) => {
    if (!deleteTarget || pendingAction === 'delete') return;

    const target = deleteTarget;
    setDeleteTarget(null);
    onDeleteSessionStarted(target);
    setPendingAction('delete');
    setErrorMessage(null);
    try {
      const response = await deleteChatSession(target.sessionId, deletionType);
      onDeletedSession(target, response);
    } catch (error) {
      onDeleteSessionFailed(target);
      setErrorMessage(toDisplayError(error).message);
    } finally {
      setPendingAction(null);
    }
  };

  return (
    <CardHeader
      className={`${styles.header} shrink-0 border-b border-[var(--pfm-border,#e2e8f0)] bg-[var(--pfm-surface,#fff)] px-4 py-3 max-md:px-3 max-md:py-2`}
      data-session-action-active={Boolean(isEditingTitle || errorMessage || deleteTarget || pendingAction)}
    >
      <div className="space-y-1">
        <div className="flex min-w-0 items-center justify-between gap-2">
          <CardTitle className="flex min-w-0 flex-1 items-center gap-2 text-sm">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--pfm-primary-soft,#eff6ff)] max-md:hidden">
              <Bot className="h-4 w-4 text-primary" />
            </span>
            {isEditingTitle ? (
              <form className="flex min-w-0 flex-1 items-center gap-1.5" onSubmit={(event) => void saveTitleEdit(event)}>
                <Input
                  autoFocus
                  value={titleInput}
                  onChange={(event) => setTitleInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Escape') {
                      event.preventDefault();
                      cancelTitleEdit();
                    }
                  }}
                  className="h-9 min-w-0 border-[var(--pfm-border,#e2e8f0)] text-sm [@media(pointer:coarse)]:h-11"
                  maxLength={CHAT_SESSION_TITLE_MAX_LENGTH}
                  aria-label={t('simulation2.chat.titleAria')}
                  aria-invalid={errorMessage ? true : undefined}
                  aria-describedby={errorMessage ? titleErrorId : undefined}
                  disabled={pendingAction === 'rename'}
                />
                <Button
                  type="submit"
                  variant="ghost"
                  size="icon"
                  className="h-9 w-9 shrink-0 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
                  disabled={pendingAction === 'rename'}
                  title={t('simulation2.chat.saveTitle')}
                >
                  {pendingAction === 'rename' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" />
                  ) : (
                    <Check className="h-3.5 w-3.5" />
                  )}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-9 w-9 shrink-0 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
                  disabled={pendingAction === 'rename'}
                  title={t('simulation2.chat.cancelTitleEdit')}
                  onClick={cancelTitleEdit}
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              </form>
            ) : (
              <span className="truncate" title={sessionTitle}>{sessionTitle}</span>
            )}
          </CardTitle>
          {!isEditingTitle && (
            <div className="flex shrink-0 items-center gap-0.5">
              <Button
                ref={editTitleButtonRef}
                type="button"
                variant="ghost"
                size="icon"
                className="h-9 w-9 text-[var(--pfm-text-muted,#64748b)] hover:text-primary [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
                disabled={actionsDisabled}
                title={currentSession ? t('simulation2.chat.editSessionTitle') : t('simulation2.chat.editSessionTitleDisabled')}
                onClick={startTitleEdit}
              >
                <Pencil className="h-3.5 w-3.5" />
              </Button>
              <Button
                ref={deleteSessionButtonRef}
                type="button"
                variant="ghost"
                size="icon"
                className="h-9 w-9 text-[var(--pfm-text-muted,#64748b)] hover:text-destructive [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
                disabled={actionsDisabled}
                title={currentSession ? t('simulation2.chat.deleteSession') : t('simulation2.chat.deleteSessionDisabled')}
                onClick={() => {
                  if (currentSession) setDeleteTarget(currentSession);
                }}
              >
                {pendingAction === 'delete' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" />
                )}
              </Button>
            </div>
          )}
        </div>
        {errorMessage && (
          <p id={titleErrorId} role="alert" className="pl-10 text-xs text-destructive">
            {errorMessage}
          </p>
        )}
      </div>
      <SessionDeleteDialog
        session={deleteTarget}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          restoreChatHeaderActionFocus(deleteSessionButtonRef.current);
        }}
        onConfirm={(deletionType) => void confirmDeleteSession(deletionType)}
      />
    </CardHeader>
  );
}

function EmptyChatState({
  displayNickname,
  examplePrompts,
  isMessagePending,
  isSendBlocked,
  onSendMessage,
}: Pick<ChatPanelProps, 'displayNickname' | 'examplePrompts' | 'isMessagePending' | 'isSendBlocked' | 'onSendMessage'>) {
  const { t } = useOptionalLanguage();

  return (
    <div className="space-y-4">
      <div className={styles.messageRow} data-chat-role="assistant">
        <div className={`${styles.avatar} bg-[var(--pfm-primary-soft,#eff6ff)]`} data-chat-avatar="assistant">
          <Bot className="h-4 w-4 text-primary" />
        </div>
        <div className={`${styles.bubble} rounded-[var(--pfm-radius-panel,0.75rem)] bg-[var(--pfm-surface-subtle,#f8fafc)]`}>
          <p className="break-words whitespace-pre-wrap text-sm font-medium text-[var(--pfm-text,#0f172a)]">
            {t('simulation2.chat.greetingPrefix')} {displayNickname}! {t('simulation2.chat.greetingSuffix')}
          </p>
        </div>
      </div>
      <div className="grid max-w-[36rem] gap-2 pl-11 max-sm:pl-0">
        {examplePrompts.map((prompt, index) => (
          <Button
            key={index}
            variant="outline"
            size="sm"
            className="h-auto min-h-11 justify-start whitespace-normal rounded-[var(--pfm-radius-control,0.5rem)] border-[var(--pfm-border,#e2e8f0)] bg-[var(--pfm-surface,#fff)] px-3 py-2 text-left text-[0.8125rem] leading-relaxed hover:bg-[var(--pfm-primary-soft,#eff6ff)]"
            onClick={() => void onSendMessage(prompt)}
            disabled={isMessagePending || isSendBlocked}
          >
            {prompt}
          </Button>
        ))}
      </div>
    </div>
  );
}

function AssistantMessageFeedbackControls({
  sessionId,
  messageId,
}: {
  sessionId: string;
  messageId: string;
}) {
  const { t } = useOptionalLanguage();
  const [selectedFeedback, setSelectedFeedback] = useState<ChatMessageFeedbackType | null>(null);
  const [pendingFeedback, setPendingFeedback] = useState<ChatMessageFeedbackType | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const saveFeedback = async (feedbackType: ChatMessageFeedbackType) => {
    if (pendingFeedback) return;

    setPendingFeedback(feedbackType);
    setErrorMessage(null);
    try {
      const response = await saveChatMessageFeedback(sessionId, messageId, { feedbackType });
      setSelectedFeedback(response.feedbackType);
    } catch (error) {
      setErrorMessage(toDisplayError(error).message);
    } finally {
      setPendingFeedback(null);
    }
  };

  return (
    <div className="mt-2 space-y-1">
      <div className="flex items-center gap-1">
        <Button
          type="button"
          variant={selectedFeedback === 'LIKE' ? 'secondary' : 'ghost'}
          size="sm"
          className="h-8 px-2 text-[0.6875rem] [@media(pointer:coarse)]:h-11"
          disabled={pendingFeedback !== null}
          aria-pressed={selectedFeedback === 'LIKE'}
          title={t('simulation2.chat.feedbackLikeTitle')}
          onClick={() => void saveFeedback('LIKE')}
        >
          {pendingFeedback === 'LIKE' ? (
            <Loader2 className="h-3 w-3 animate-spin motion-reduce:animate-none" />
          ) : (
            <ThumbsUp className="h-3 w-3" />
          )}
          {t('simulation2.chat.feedbackLike')}
        </Button>
        <Button
          type="button"
          variant={selectedFeedback === 'DISLIKE' ? 'secondary' : 'ghost'}
          size="sm"
          className="h-8 px-2 text-[0.6875rem] [@media(pointer:coarse)]:h-11"
          disabled={pendingFeedback !== null}
          aria-pressed={selectedFeedback === 'DISLIKE'}
          title={t('simulation2.chat.feedbackDislikeTitle')}
          onClick={() => void saveFeedback('DISLIKE')}
        >
          {pendingFeedback === 'DISLIKE' ? (
            <Loader2 className="h-3 w-3 animate-spin motion-reduce:animate-none" />
          ) : (
            <ThumbsDown className="h-3 w-3" />
          )}
          {t('simulation2.chat.feedbackDislike')}
        </Button>
      </div>
      {errorMessage && (
        <p role="alert" className="text-[0.625rem] text-destructive">
          {errorMessage}
        </p>
      )}
    </div>
  );
}

function ChatMessages({
  messages,
  sessionId,
  canRateAssistantMessages,
  onRestoreFailedMessage,
}: {
  messages: ChatMessage[];
  sessionId: string | null;
  canRateAssistantMessages: boolean;
  onRestoreFailedMessage: (message: ChatMessage) => void;
}) {
  const { t } = useOptionalLanguage();

  return (
    <div
      className="space-y-4"
      role="log"
      aria-label={t('simulation2.chat.messageLog')}
      aria-live="polite"
      aria-relevant="additions"
      aria-atomic="false"
    >
      {messages.map((message) => {
        const messageKey = getChatMessageKey(message);
        const messageText = getMessageText(message);
        const responseProcessingFailed = message.role === 'user'
          && message.deliveryStatus === 'sent' && message.processingStatus === 'failed';
        const canShowFeedback = canRateAssistantMessages
          && message.role === 'assistant'
          && !!sessionId
          && !!message.id;

        if (message.role === 'system') {
          return (
            <div
              key={messageKey}
              className="px-3 py-2 text-center text-xs italic text-[var(--pfm-text-muted,#64748b)] [overflow-wrap:anywhere]"
            >
              {messageText}
            </div>
          );
        }

        return (
          <div key={messageKey} className={styles.messageRow} data-chat-role={message.role}>
            {message.role === 'assistant' && (
              <div className={`${styles.avatar} bg-[var(--pfm-primary-soft,#eff6ff)]`} data-chat-avatar="assistant">
                <Bot className="h-4 w-4 text-primary" />
              </div>
            )}
            <div className={`${styles.bubble} rounded-[var(--pfm-radius-panel,0.75rem)] ${
              message.role === 'user'
                ? message.deliveryStatus === 'failed'
                  ? 'border border-[color:color-mix(in_srgb,var(--pfm-status-danger,#b23b47)_35%,transparent)] bg-[var(--pfm-status-danger-soft,#fff0f1)] text-[var(--pfm-status-danger,#b23b47)]'
                  : 'bg-[var(--pfm-primary,#1d4ed8)] text-white'
                : 'bg-[var(--pfm-surface-subtle,#f8fafc)] text-[var(--pfm-text,#0f172a)]'
            }`}>
              {message.role === 'assistant' ? (
                <>
                  {message.id && message.analysisEvidence?.status === 'recorded' && <AnalysisEvidenceReferences messageId={message.id} />}
                  {messageText && <MarkdownMessage content={messageText} className="max-md:text-[0.8125rem] [overflow-wrap:anywhere]" />}
                  {message.id && message.analysisEvidence && <AnalysisEvidenceEntry messageId={message.id} receipt={message.analysisEvidence} />}
                  {message.id && message.parameterEvidence && <ParameterEvidenceEntry messageId={message.id} receipt={message.parameterEvidence} />}
                  {message.id && sessionId && message.researchEvidence?.status === 'recorded' && <ResearchEvidenceEntry sessionId={sessionId} messageId={message.id} />}
                  {message.id && sessionId && message.researchDraftReview?.status === 'recorded' && <ResearchDraftReviewEntry sessionId={sessionId} messageId={message.id} />}
                  {sessionId && message.images?.map(image => (
                    <ChatOriginalImage key={`${sessionId}:${image.assetId}`} sessionId={sessionId} image={image} />
                  ))}
                </>
              ) : (
                <p className="break-words whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">{messageText}</p>
              )}
              {canShowFeedback && (
                <AssistantMessageFeedbackControls
                  sessionId={sessionId}
                  messageId={message.id as string}
                />
              )}
              <div className={styles.metadata}>
                <span>{message.timestamp.toLocaleTimeString()}</span>
                {message.role === 'user' && message.deliveryStatus === 'sending' && (
                  <span className="inline-flex items-center gap-1" role="status">
                    <Loader2 className="h-3 w-3 animate-spin motion-reduce:animate-none" />
                    {t('simulation2.chat.deliverySending')}
                  </span>
                )}
                {message.role === 'user' && message.deliveryStatus === 'sent' && (
                  <span className="inline-flex items-center gap-1" role="status">
                    {responseProcessingFailed ? <AlertCircle className="h-3 w-3" /> : <CheckCircle2 className="h-3 w-3" />}
                    {t(responseProcessingFailed ? 'simulation2.chat.assistantStatusFailed' : 'simulation2.chat.deliverySent')}
                  </span>
                )}
              </div>
              {responseProcessingFailed && (
                <p className="mt-2 border-t border-white/30 pt-2 text-xs text-white/90" role="alert">
                  {t('simulation2.chat.responseProcessingFailed')}
                </p>
              )}
              {message.role === 'user' && message.deliveryStatus === 'failed' && (
                <div className="mt-2 border-t border-[color:color-mix(in_srgb,var(--pfm-status-danger,#b23b47)_25%,transparent)] pt-2 text-xs">
                  <p className="flex items-start gap-1.5 font-medium" role="alert">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{message.deliveryFailureKind === 'not_submitted'
                      ? message.deliveryError || t('simulation2.chat.notSubmitted')
                      : t('simulation2.chat.deliveryFailed')}</span>
                  </p>
                  <p className="mt-1 text-[var(--pfm-status-danger,#b23b47)]">
                    {t(message.deliveryFailureKind === 'not_submitted'
                      ? 'simulation2.chat.notSubmittedHint'
                      : 'simulation2.chat.deliveryFailedHint')}
                  </p>
                  <Button
                    className="mt-2 min-h-9 px-2.5 text-[var(--pfm-status-danger,#b23b47)] [@media(pointer:coarse)]:min-h-11"
                    onClick={() => onRestoreFailedMessage(message)}
                    size="sm"
                    type="button"
                    variant="outline"
                  >
                    <Pencil className="mr-1.5 h-3.5 w-3.5" />
                    {t('simulation2.chat.restoreDraft')}
                  </Button>
                </div>
              )}
              {message.role === 'user'
                && message.deliveryStatus === 'sent'
                && message.deliveryError && (
                <p className="mt-2 border-t border-white/30 pt-2 text-xs text-white/90" role="alert">
                  {message.deliveryError}
                </p>
              )}
            </div>
            {message.role === 'user' && (
              <div className={`${styles.avatar} bg-[var(--pfm-primary,#1d4ed8)]`} data-chat-avatar="user">
                <User className="h-4 w-4 text-white" />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function AssistantPendingMessage() {
  return (
    <div className={styles.messageRow} data-chat-role="assistant" role="status" aria-live="polite">
      <div className={`${styles.avatar} bg-[var(--pfm-primary-soft,#eff6ff)]`} data-chat-avatar="assistant">
        <Bot className="h-4 w-4 text-primary" aria-hidden="true" />
      </div>
      <div className={`${styles.bubble} rounded-[var(--pfm-radius-panel,0.75rem)] bg-[var(--pfm-surface-subtle,#f8fafc)]`}>
        <div className="flex items-center gap-2 text-[0.8125rem] text-[var(--pfm-text-muted,#64748b)]">
          <Loader2 className="h-3.5 w-3.5 flex-shrink-0 animate-spin text-primary motion-reduce:animate-none" aria-hidden="true" />
          <AssistantPendingText />
        </div>
      </div>
    </div>
  );
}

function ChatInput({
  isActive,
  input,
  messageInputId = 'simulation-chat-message',
  isMessagePending,
  isSendBlocked,
  onInputChange,
  onSendMessage,
}: Pick<ChatPanelProps, 'isActive' | 'input' | 'messageInputId' | 'isMessagePending' | 'isSendBlocked' | 'onInputChange' | 'onSendMessage'>) {
  const { t } = useOptionalLanguage();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const isMobilePresentation = useMobileWorkbenchPresentation() === true;

  useEffect(() => {
    if (isActive && textareaRef.current) {
      resizeChatTextarea(textareaRef.current);
    }
  }, [input, isActive, isMobilePresentation]);

  useEffect(() => {
    if (!isActive || !textareaRef.current) return;
    const textarea = textareaRef.current;
    const resize = () => resizeChatTextarea(textarea);
    window.addEventListener('resize', resize);
    window.visualViewport?.addEventListener('resize', resize);
    return () => {
      window.removeEventListener('resize', resize);
      window.visualViewport?.removeEventListener('resize', resize);
    };
  }, [isActive]);

  return (
    <div className="flex items-end gap-2">
      <Textarea
        ref={textareaRef}
        id={messageInputId}
        name="message"
        rows={1}
        value={input}
        onChange={(event) => onInputChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault();
            void onSendMessage();
          }
        }}
        aria-label={t('simulation2.chat.messageInputLabel')}
        placeholder={t(isMobilePresentation ? 'simulation2.chat.messageInputLabel' : 'simulation2.chat.inputPlaceholder')}
        className={`${styles.input} resize-none overflow-hidden rounded-[var(--pfm-radius-control,0.5rem)] border-[var(--pfm-border-strong,#cbd5e1)] bg-[var(--pfm-surface,#fff)] px-4 py-3 text-sm leading-5 focus-visible:ring-[var(--pfm-primary,#1d4ed8)]`}
        disabled={isMessagePending || isSendBlocked}
      />
      <Button
        onClick={() => void onSendMessage()}
        data-workbench-chat-send="true"
        disabled={!input.trim() || isMessagePending || isSendBlocked}
        size={null}
        aria-label={t('simulation2.chat.sendMessage')}
        className={`${styles.sendButton} flex-shrink-0 rounded-[var(--pfm-radius-control,0.5rem)] p-0 [&_svg]:h-5 [&_svg]:w-5`}
        title={t('simulation2.chat.sendMessage')}
      >
        {isMessagePending
          ? <Loader2 className="animate-spin motion-reduce:animate-none" />
          : <Send />}
      </Button>
    </div>
  );
}

export function ChatPanel({
  className,
  isActive,
  messages,
  isWorkflowActive,
  displayNickname,
  examplePrompts,
  isMessagePending,
  isSendBlocked,
  sendBlockedReason,
  isAwaitingAssistantResponse,
  chatSessionId,
  input,
  messageInputId,
  onInputChange,
  currentSession,
  isBackendActionPending,
  onDeleteSessionStarted,
  onDeleteSessionFailed,
  onDeletedSession,
  onRenamedSession,
  onSendMessage,
  onRestoreFailedMessage,
  canRateAssistantMessages,
}: ChatPanelProps) {
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const shouldAutoScrollRef = useRef(true);

  useEffect(() => {
    const viewport = chatScrollRef.current?.querySelector<HTMLDivElement>('[data-radix-scroll-area-viewport]');
    if (!viewport) return;

    const updateAutoScrollPreference = () => {
      const distanceFromBottom = viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight;
      shouldAutoScrollRef.current = distanceFromBottom <= CHAT_AUTO_SCROLL_THRESHOLD;
    };

    viewport.addEventListener('scroll', updateAutoScrollPreference, { passive: true });

    return () => viewport.removeEventListener('scroll', updateAutoScrollPreference);
  }, []);

  useEffect(() => {
    if (isActive && shouldAutoScrollRef.current) {
      const scrollBehavior = typeof window.matchMedia === 'function'
        && window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'auto'
        : 'smooth';
      scrollScrollAreaToBottom(chatScrollRef.current, scrollBehavior);
    }
  }, [
    isAwaitingAssistantResponse,
    isMessagePending,
    messages,
    isActive,
  ]);

  return (
    <Card data-workbench-chat-panel="true" className={`flex min-h-0 flex-col overflow-hidden rounded-none border-0 bg-[var(--pfm-surface,#fff)] text-[var(--pfm-text,#0f172a)] shadow-none ${className}`}>
      <ChatPanelHeader
        currentSession={currentSession}
        onDeleteSessionStarted={onDeleteSessionStarted}
        onDeleteSessionFailed={onDeleteSessionFailed}
        onDeletedSession={onDeletedSession}
        onRenamedSession={onRenamedSession}
        isBackendActionPending={isBackendActionPending}
      />

      <CardContent className={`${styles.content} flex min-h-0 flex-1 flex-col p-0`}>
        <ScrollArea
          ref={chatScrollRef}
          className={`${styles.messageScroll} min-h-0 flex-1`}
        >
          <div className={`${styles.messages} w-full`}>
            {messages.length === 0 && !isWorkflowActive && !isAwaitingAssistantResponse ? (
              <EmptyChatState
                displayNickname={displayNickname}
                examplePrompts={examplePrompts}
                isMessagePending={isMessagePending}
                isSendBlocked={isSendBlocked}
                onSendMessage={onSendMessage}
              />
            ) : (
              <div className="space-y-4">
                <ChatMessages
                  messages={messages}
                  sessionId={chatSessionId}
                  canRateAssistantMessages={canRateAssistantMessages}
                  onRestoreFailedMessage={onRestoreFailedMessage}
                />
                {isAwaitingAssistantResponse && <AssistantPendingMessage key={chatSessionId ?? 'new-chat'} />}
              </div>
            )}
          </div>
        </ScrollArea>

        <div className={`${styles.composer} shrink-0 border-t border-[var(--pfm-border,#e2e8f0)] bg-[var(--pfm-surface,#fff)]`}>
          <div className="w-full space-y-2">
            {sendBlockedReason && (
              <p className="text-xs text-[var(--pfm-warning,#b45309)]" role="status">
                {sendBlockedReason}
              </p>
            )}
            <ReviewedReferenceControl disabled={isMessagePending || isSendBlocked} />
            <ChatInput
              isActive={isActive}
              input={input}
              messageInputId={messageInputId}
              isMessagePending={isMessagePending}
              isSendBlocked={isSendBlocked}
              onInputChange={onInputChange}
              onSendMessage={onSendMessage}
            />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
