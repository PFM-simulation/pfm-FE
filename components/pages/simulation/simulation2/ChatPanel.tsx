'use client';

import React, { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Bot,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  HelpCircle,
  Loader2,
  Pencil,
  Play,
  Send,
  StopCircle,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  User,
  X,
} from 'lucide-react';

import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import { MarkdownMessage } from '@/components/simulation/sessions/MarkdownMessage';
import { SessionDeleteDialog } from '@/components/simulation/sessions/SessionListView';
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
  type ChatMessageFeedbackType,
  type ChatSessionSummary,
  type DeleteChatSessionResponse,
  type UpdateChatSessionResponse,
} from '@/lib/api/chatSessions';

import { toDisplayError } from './workflowHelpers';
import type { ChatMessage, WorkflowState } from './workflowTypes';

const CHAT_TEXTAREA_MIN_HEIGHT = 52;
const CHAT_TEXTAREA_MAX_HEIGHT = 132;
const CHAT_SESSION_TITLE_MAX_LENGTH = 200;

type ChatWorkflowView = Pick<
  WorkflowState,
  | 'chatSessionId'
  | 'currentStep'
  | 'error'
  | 'errorDetails'
  | 'events'
  | 'missingFields'
  | 'stage'
>;

interface ChatPanelProps {
  className: string;
  messages: ChatMessage[];
  isWorkflowActive: boolean;
  displayNickname: string;
  examplePrompts: string[];
  isLoading: boolean;
  isAwaitingAssistantResponse: boolean;
  workflow: ChatWorkflowView;
  displayMissingFields: string[];
  needsLlmValidationReview: boolean;
  globalError: string | null;
  input: string;
  onInputChange: (value: string) => void;
  currentSession: ChatSessionSummary | null;
  isBackendActionPending: boolean;
  onDeletedSession: (
    session: ChatSessionSummary,
    response: DeleteChatSessionResponse,
  ) => void;
  onRenamedSession: (
    previous: ChatSessionSummary,
    updated: UpdateChatSessionResponse,
  ) => void;
  onSendMessage: (messageContent?: string) => void | Promise<void>;
  canStartSimulation: boolean;
  isEditing: boolean;
  onStartSimulation: () => void | Promise<void>;
  canStopJob: boolean;
  isStopJobDisabled: boolean;
  stopJobButtonTitle: string;
  stopJobButtonLabel: string;
  isCancelJobPending: boolean;
  onStopWorkflow: () => void | Promise<unknown>;
  canShowOpenViz: boolean;
  canOpenViz: boolean;
  openVizButtonTitle: string;
  isOpenVizPending: boolean;
  onOpenLatestResultVisualization: () => void | Promise<void>;
  canCloseViz: boolean;
  isCloseVizPending: boolean;
  onCloseCurrentVisualization: () => void | Promise<void>;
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
  const maxHeight = Math.max(CHAT_TEXTAREA_MAX_HEIGHT, lineHeight + verticalPadding + verticalBorder);
  const nextHeight = Math.min(Math.max(textarea.scrollHeight, CHAT_TEXTAREA_MIN_HEIGHT), maxHeight);

  textarea.style.height = `${nextHeight}px`;
  textarea.style.overflowY = textarea.scrollHeight > maxHeight ? 'auto' : 'hidden';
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

  return [
    message.role,
    toStableTimestampKey(message.timestamp),
    toStableKeyPart(message.content),
  ].join(':');
}

function getJobEventKey(event: WorkflowState['events'][number]): string {
  if (event.eventId) return event.eventId;

  return [
    event.type || 'event',
    toStableTimestampKey(event.createdAt),
    toStableKeyPart(event.message),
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
  onDeletedSession,
  onRenamedSession,
}: {
  currentSession: ChatSessionSummary | null;
  isBackendActionPending: boolean;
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

  const cancelTitleEdit = () => {
    if (pendingAction === 'rename') return;
    setIsEditingTitle(false);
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
      setIsEditingTitle(false);
      setErrorMessage(null);
      return;
    }

    setPendingAction('rename');
    setErrorMessage(null);
    try {
      const updated = await updateChatSession(currentSession.sessionId, { title: nextTitle });
      onRenamedSession(currentSession, updated);
      setIsEditingTitle(false);
    } catch (error) {
      setErrorMessage(toDisplayError(error).message);
    } finally {
      setPendingAction(null);
    }
  };

  const confirmDeleteSession = async () => {
    if (!deleteTarget || pendingAction === 'delete') return;

    const target = deleteTarget;
    setPendingAction('delete');
    setErrorMessage(null);
    try {
      const response = await deleteChatSession(target.sessionId);
      onDeletedSession(target, response);
      setDeleteTarget(null);
    } catch (error) {
      setErrorMessage(toDisplayError(error).message);
    } finally {
      setPendingAction(null);
    }
  };

  return (
    <CardHeader className="shrink-0 border-b border-[var(--pfm-border,#e2e8f0)] bg-[var(--pfm-surface,#fff)] px-4 py-3">
      <div className="space-y-1">
        <div className="flex min-w-0 items-center justify-between gap-2">
          <CardTitle className="flex min-w-0 flex-1 items-center gap-2 text-sm">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--pfm-primary-soft,#eff6ff)]">
              <Bot className="h-4 w-4 text-[var(--pfm-primary,#1d4ed8)]" />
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
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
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
                type="button"
                variant="ghost"
                size="icon"
                className="h-9 w-9 text-[var(--pfm-text-muted,#64748b)] hover:text-[var(--pfm-primary,#1d4ed8)] [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
                disabled={actionsDisabled}
                title={currentSession ? t('simulation2.chat.editSessionTitle') : t('simulation2.chat.editSessionTitleDisabled')}
                onClick={startTitleEdit}
              >
                <Pencil className="h-3.5 w-3.5" />
              </Button>
              <Button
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
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" />
                )}
              </Button>
            </div>
          )}
        </div>
        {errorMessage && (
          <p role="alert" className="pl-10 text-xs text-destructive">
            {errorMessage}
          </p>
        )}
      </div>
      <SessionDeleteDialog
        session={deleteTarget}
        deleting={pendingAction === 'delete'}
        onOpenChange={(open) => {
          if (!open && pendingAction !== 'delete') setDeleteTarget(null);
        }}
        onConfirm={() => void confirmDeleteSession()}
      />
    </CardHeader>
  );
}

function EmptyChatState({
  displayNickname,
  examplePrompts,
  isLoading,
  onSendMessage,
}: Pick<ChatPanelProps, 'displayNickname' | 'examplePrompts' | 'isLoading' | 'onSendMessage'>) {
  const { t } = useOptionalLanguage();

  return (
    <div className="space-y-4">
      <div className="flex justify-start gap-3">
        <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-[var(--pfm-primary-soft,#eff6ff)]">
          <Bot className="h-4 w-4 text-[var(--pfm-primary,#1d4ed8)]" />
        </div>
        <div className="max-w-[min(42rem,88%)] rounded-[var(--pfm-radius-panel,0.75rem)] bg-[var(--pfm-surface-subtle,#f8fafc)] px-4 py-3">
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
            className="h-auto min-h-11 justify-start whitespace-normal rounded-[var(--pfm-radius-control,0.5rem)] border-[var(--pfm-border,#e2e8f0)] bg-[var(--pfm-surface,#fff)] px-3 py-2 text-left text-[13px] leading-relaxed hover:bg-[var(--pfm-primary-soft,#eff6ff)]"
            onClick={() => void onSendMessage(prompt)}
            disabled={isLoading}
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
          className="h-8 px-2 text-[11px] [@media(pointer:coarse)]:h-11"
          disabled={pendingFeedback !== null}
          aria-pressed={selectedFeedback === 'LIKE'}
          title="AI 응답 좋아요"
          onClick={() => void saveFeedback('LIKE')}
        >
          {pendingFeedback === 'LIKE' ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <ThumbsUp className="h-3 w-3" />
          )}
          좋아요
        </Button>
        <Button
          type="button"
          variant={selectedFeedback === 'DISLIKE' ? 'secondary' : 'ghost'}
          size="sm"
          className="h-8 px-2 text-[11px] [@media(pointer:coarse)]:h-11"
          disabled={pendingFeedback !== null}
          aria-pressed={selectedFeedback === 'DISLIKE'}
          title="AI 응답 싫어요"
          onClick={() => void saveFeedback('DISLIKE')}
        >
          {pendingFeedback === 'DISLIKE' ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <ThumbsDown className="h-3 w-3" />
          )}
          싫어요
        </Button>
      </div>
      {errorMessage && (
        <p role="alert" className="text-[10px] text-destructive">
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
}: {
  messages: ChatMessage[];
  sessionId: string | null;
  canRateAssistantMessages: boolean;
}) {
  return (
    <>
      {messages.map((message) => {
        const messageKey = getChatMessageKey(message);
        const messageText = getMessageText(message);
        const canShowFeedback = canRateAssistantMessages
          && message.role === 'assistant'
          && !!sessionId
          && !!message.id;

        if (message.role === 'system') {
          return (
            <div
              key={messageKey}
              className="px-3 py-2 text-center text-xs italic text-[var(--pfm-text-muted,#64748b)]"
            >
              {messageText}
            </div>
          );
        }

        return (
          <div key={messageKey} className={`flex gap-3 ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            {message.role === 'assistant' && (
              <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-[var(--pfm-primary-soft,#eff6ff)]">
                <Bot className="h-4 w-4 text-[var(--pfm-primary,#1d4ed8)]" />
              </div>
            )}
            <div className={`rounded-[var(--pfm-radius-panel,0.75rem)] px-4 py-3 ${
              message.role === 'user'
                ? 'max-w-[80%] bg-[var(--pfm-primary,#1d4ed8)] text-white'
                : 'max-w-[min(42rem,88%)] bg-[var(--pfm-surface-subtle,#f8fafc)] text-[var(--pfm-text,#0f172a)]'
            }`}>
              {message.role === 'assistant' ? (
                <MarkdownMessage content={messageText} className="max-md:text-[13px]" />
              ) : (
                <p className="break-words whitespace-pre-wrap text-sm">{messageText}</p>
              )}
              {canShowFeedback && (
                <AssistantMessageFeedbackControls
                  sessionId={sessionId}
                  messageId={message.id as string}
                />
              )}
              <span className="mt-1.5 block text-xs opacity-60">
                {message.timestamp.toLocaleTimeString()}
              </span>
            </div>
            {message.role === 'user' && (
              <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-[var(--pfm-primary,#1d4ed8)]">
                <User className="h-4 w-4 text-white" />
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}

function AssistantPendingMessage() {
  return (
    <div className="flex justify-start gap-3" role="status" aria-live="polite">
      <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-[var(--pfm-primary-soft,#eff6ff)]">
        <Bot className="h-4 w-4 text-[var(--pfm-primary,#1d4ed8)]" />
      </div>
      <div className="max-w-[min(42rem,88%)] rounded-[var(--pfm-radius-panel,0.75rem)] bg-[var(--pfm-surface-subtle,#f8fafc)] px-4 py-3">
        <div className="flex items-center gap-2 text-[13px] text-[var(--pfm-text-muted,#64748b)]">
          <Loader2 className="h-3.5 w-3.5 flex-shrink-0 animate-spin text-[var(--pfm-primary,#1d4ed8)]" />
          <span className="break-words">챗봇이 답변을 생성중입니다.</span>
        </div>
      </div>
    </div>
  );
}

function JobEventLog({
  events,
  currentStep,
  isLoading,
}: Pick<ChatWorkflowView, 'events' | 'currentStep'> & { isLoading: boolean }) {
  if (events.length === 0) return null;

  return (
    <div className="ml-11 max-w-[42rem] rounded-[var(--pfm-radius-panel,0.75rem)] bg-[var(--pfm-surface-inset,#f1f5f9)] px-3 py-2.5 max-sm:ml-0">
        <div className="space-y-1.5">
          {events.slice(-5).map((event) => {
            const isFailed = event.type?.toLowerCase().includes('fail');
            return (
              <div key={getJobEventKey(event)} className="flex items-start gap-2 text-[13px] text-[var(--pfm-text-muted,#64748b)]">
                {isFailed
                  ? <AlertCircle className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-red-500" />
                  : <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-green-600" />
                }
                <span className={`break-words ${isFailed ? 'text-red-500' : ''}`}>{typeof event.message === 'string' ? event.message : JSON.stringify(event.message)}</span>
              </div>
            );
          })}
          {isLoading && (
            <div className="flex items-start gap-2 text-[13px] text-[var(--pfm-primary,#1d4ed8)]">
              <Loader2 className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 animate-spin" />
              <span className="break-words">{currentStep}</span>
            </div>
          )}
        </div>
    </div>
  );
}

function MissingFieldsNotice({
  missingFields,
  stage,
  displayMissingFields,
  needsLlmValidationReview,
}: Pick<ChatWorkflowView, 'missingFields' | 'stage'> & Pick<ChatPanelProps, 'displayMissingFields' | 'needsLlmValidationReview'>) {
  if (missingFields.length === 0 || stage !== 'draft') return null;

  return (
    <div className="flex justify-start gap-3">
      <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-amber-500/10">
        <HelpCircle className="h-4 w-4 text-amber-600" />
      </div>
      <div className="max-w-[min(42rem,88%)] rounded-[var(--pfm-radius-panel,0.75rem)] border-l-2 border-amber-400 bg-amber-50 px-4 py-3 dark:bg-amber-950/20">
        <p className="mb-2 text-[13px] font-medium text-amber-800 dark:text-amber-300">
          {needsLlmValidationReview && displayMissingFields.length === 0
            ? '파라미터 값 검토가 필요합니다'
            : '파라미터 검토가 필요합니다'}
        </p>
        {displayMissingFields.length > 0 && (
          <p className="text-[13px] text-amber-800 dark:text-amber-300">
            누락된 파라미터: {displayMissingFields.join(', ')}
          </p>
        )}
        <p className="mt-2 text-xs leading-5 text-amber-700 dark:text-amber-400">
          {needsLlmValidationReview && displayMissingFields.length === 0
            ? '필수 항목은 채워졌습니다. 숫자 범위와 파라미터 조합이 물리적으로 타당한지 확인해주세요.'
            : '파라미터 패널에서 값을 직접 입력하거나 기본값을 적용해주세요.'}
        </p>
      </div>
    </div>
  );
}

function WorkflowErrorNotice({
  error,
  errorDetails,
}: Pick<ChatWorkflowView, 'error' | 'errorDetails'>) {
  if (errorDetails) {
    return (
      <div className="flex justify-start gap-3">
        <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-destructive/10">
          <AlertCircle className="h-4 w-4 text-destructive" />
        </div>
        <div className="max-w-[92%] flex-1">
          <ApiErrorNotice error={errorDetails} showDetails compact />
        </div>
      </div>
    );
  }

  if (!error) return null;

  return (
    <div className="flex justify-start gap-3">
      <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-destructive/10">
        <AlertCircle className="h-4 w-4 text-destructive" />
      </div>
      <div className="max-w-[92%] flex-1">
        <ApiErrorNotice error={toDisplayError(error)} compact />
      </div>
    </div>
  );
}

function StartSimulationNotice({
  canStartSimulation,
  isLoading,
  isEditing,
  onStartSimulation,
}: Pick<ChatPanelProps, 'canStartSimulation' | 'isLoading' | 'isEditing' | 'onStartSimulation'>) {
  const { t } = useOptionalLanguage();

  if (!canStartSimulation) return null;

  return (
    <div className="flex justify-start gap-3">
      <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-[var(--pfm-primary-soft,#eff6ff)]">
        <Play className="h-4 w-4 text-[var(--pfm-primary,#1d4ed8)]" />
      </div>
      <div className="max-w-[min(42rem,88%)] rounded-[var(--pfm-radius-panel,0.75rem)] border-l-2 border-[var(--pfm-primary,#1d4ed8)] bg-[var(--pfm-primary-soft,#eff6ff)] px-4 py-3">
        <p className="mb-2 text-[13px] font-medium text-[var(--pfm-primary,#1d4ed8)]">
          {t('simulation2.chat.startNoticeTitle')}
        </p>
        <p className="mb-3 text-[13px] text-[var(--pfm-text-muted,#64748b)]">
          {t('simulation2.chat.startNoticeDescription')}
        </p>
        <Button
          size="sm"
          className="h-9 text-xs [@media(pointer:coarse)]:h-11"
          disabled={isLoading || isEditing}
          onClick={() => void onStartSimulation()}
        >
          <Play className="h-3 w-3 mr-1.5" />
          {t('simulation2.chat.startSimulation')}
        </Button>
      </div>
    </div>
  );
}

function ReadyNotice({ stage }: Pick<ChatWorkflowView, 'stage'>) {
  const { t } = useOptionalLanguage();

  if (stage !== 'ready') return null;

  return (
    <div className="flex justify-start gap-3">
      <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-green-500/10">
        <CheckCircle2 className="h-4 w-4 text-green-600" />
      </div>
      <div className="max-w-[min(42rem,88%)] rounded-[var(--pfm-radius-panel,0.75rem)] border-l-2 border-green-500 bg-green-50 px-4 py-3 dark:bg-green-950/20">
        <p className="mb-1 text-[13px] font-medium text-green-700 dark:text-green-400">{t('simulation2.chat.simulationCompleted')}!</p>
        <p className="text-[13px] text-[var(--pfm-text-muted,#64748b)]">
          {t('simulation2.chat.readyNoticeDescription')}
        </p>
      </div>
    </div>
  );
}

function ChatActionToolbar({
  canStopJob,
  isStopJobDisabled,
  stopJobButtonTitle,
  stopJobButtonLabel,
  isCancelJobPending,
  onStopWorkflow,
  canShowOpenViz,
  canOpenViz,
  openVizButtonTitle,
  isBackendActionPending,
  isOpenVizPending,
  onOpenLatestResultVisualization,
  canCloseViz,
  isCloseVizPending,
  onCloseCurrentVisualization,
}: Pick<
  ChatPanelProps,
  | 'canStopJob'
  | 'isStopJobDisabled'
  | 'stopJobButtonTitle'
  | 'stopJobButtonLabel'
  | 'isCancelJobPending'
  | 'onStopWorkflow'
  | 'canShowOpenViz'
  | 'canOpenViz'
  | 'openVizButtonTitle'
  | 'isBackendActionPending'
  | 'isOpenVizPending'
  | 'onOpenLatestResultVisualization'
  | 'canCloseViz'
  | 'isCloseVizPending'
  | 'onCloseCurrentVisualization'
>) {
  const { t } = useOptionalLanguage();

  if (!canStopJob && !canShowOpenViz && !canCloseViz) return null;

  return (
    <div className="mb-2 flex flex-wrap gap-2">
      {canStopJob && (
        <Button
          onClick={() => void onStopWorkflow()}
          variant="destructive"
          size="sm"
          className="h-9 text-xs [@media(pointer:coarse)]:h-11"
          disabled={isStopJobDisabled}
          title={stopJobButtonTitle}
        >
          {isCancelJobPending ? (
            <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
          ) : (
            <StopCircle className="h-3.5 w-3.5 mr-1" />
          )}
          {stopJobButtonLabel}
        </Button>
      )}
      {canShowOpenViz && (
        <Button
          onClick={() => void onOpenLatestResultVisualization()}
          disabled={isBackendActionPending || !canOpenViz}
          variant={canOpenViz ? 'default' : 'secondary'}
          size="sm"
          title={isBackendActionPending ? t('simulation2.requestPending') : openVizButtonTitle}
          className={`h-9 text-xs [@media(pointer:coarse)]:h-11 ${canOpenViz && !isBackendActionPending ? '' : 'cursor-not-allowed opacity-60'}`}
        >
          {isOpenVizPending ? (
            <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
          ) : canOpenViz ? (
            <Eye className="h-3.5 w-3.5 mr-1" />
          ) : (
            <EyeOff className="h-3.5 w-3.5 mr-1" />
          )}
          {t('simulation2.openVisualization')}
        </Button>
      )}
      {canCloseViz && (
        <Button
          onClick={() => void onCloseCurrentVisualization()}
          variant="outline"
          size="sm"
          className="h-9 border-[var(--pfm-border,#e2e8f0)] text-xs [@media(pointer:coarse)]:h-11"
          disabled={isBackendActionPending}
          title={isBackendActionPending ? t('simulation2.requestPending') : t('simulation2.closeVisualization')}
        >
          {isCloseVizPending ? (
            <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
          ) : (
            <EyeOff className="h-3.5 w-3.5 mr-1" />
          )}
          {t('simulation2.closeVisualization')}
        </Button>
      )}
    </div>
  );
}

function ChatInput({
  input,
  isLoading,
  onInputChange,
  onSendMessage,
}: Pick<ChatPanelProps, 'input' | 'isLoading' | 'onInputChange' | 'onSendMessage'>) {
  const { t } = useOptionalLanguage();
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (textareaRef.current) {
      resizeChatTextarea(textareaRef.current);
    }
  }, [input]);

  return (
    <div className="flex items-end gap-2">
      <Textarea
        ref={textareaRef}
        id="simulation-chat-message"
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
        placeholder={t('simulation2.chat.inputPlaceholder')}
        className="h-[52px] min-h-[52px] resize-none overflow-hidden rounded-[var(--pfm-radius-control,0.5rem)] border-[var(--pfm-border-strong,#cbd5e1)] bg-[var(--pfm-surface,#fff)] px-4 py-3 text-sm leading-5 focus-visible:ring-[var(--pfm-primary,#1d4ed8)]"
        disabled={isLoading}
      />
      <Button
        onClick={() => void onSendMessage()}
        disabled={!input.trim() || isLoading}
        size={null}
        className="h-[52px] w-[52px] flex-shrink-0 rounded-[var(--pfm-radius-control,0.5rem)] p-0 [&_svg]:h-5 [&_svg]:w-5"
        title={t('simulation2.chat.sendMessage')}
      >
        {isLoading
          ? <Loader2 className="animate-spin" />
          : <Send />}
      </Button>
    </div>
  );
}

export function ChatPanel({
  className,
  messages,
  isWorkflowActive,
  displayNickname,
  examplePrompts,
  isLoading,
  isAwaitingAssistantResponse,
  workflow,
  displayMissingFields,
  needsLlmValidationReview,
  globalError,
  input,
  onInputChange,
  currentSession,
  isBackendActionPending,
  onDeletedSession,
  onRenamedSession,
  onSendMessage,
  canStartSimulation,
  isEditing,
  onStartSimulation,
  canStopJob,
  isStopJobDisabled,
  stopJobButtonTitle,
  stopJobButtonLabel,
  isCancelJobPending,
  onStopWorkflow,
  canShowOpenViz,
  canOpenViz,
  openVizButtonTitle,
  isOpenVizPending,
  onOpenLatestResultVisualization,
  canCloseViz,
  isCloseVizPending,
  onCloseCurrentVisualization,
  canRateAssistantMessages,
}: ChatPanelProps) {
  const chatScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollScrollAreaToBottom(chatScrollRef.current);
  }, [messages, isAwaitingAssistantResponse, workflow.events, workflow.stage]);

  return (
    <Card className={`flex min-h-0 flex-col overflow-hidden rounded-none border-0 bg-[var(--pfm-surface,#fff)] text-[var(--pfm-text,#0f172a)] shadow-none ${className}`}>
      <ChatPanelHeader
        currentSession={currentSession}
        onDeletedSession={onDeletedSession}
        onRenamedSession={onRenamedSession}
        isBackendActionPending={isBackendActionPending}
      />

      <CardContent className="flex min-h-0 flex-1 flex-col p-0">
        <ScrollArea
          ref={chatScrollRef}
          className="min-h-0 flex-1"
        >
          <div className="mx-auto w-full max-w-[720px] px-4 py-5 max-sm:px-3 max-sm:py-4">
            {messages.length === 0 && !isWorkflowActive ? (
              <EmptyChatState
                displayNickname={displayNickname}
                examplePrompts={examplePrompts}
                isLoading={isLoading}
                onSendMessage={onSendMessage}
              />
            ) : (
              <div className="space-y-4">
                <ChatMessages
                  messages={messages}
                  sessionId={workflow.chatSessionId}
                  canRateAssistantMessages={canRateAssistantMessages}
                />
              {isAwaitingAssistantResponse && <AssistantPendingMessage />}
              <JobEventLog
                events={workflow.events}
                currentStep={workflow.currentStep}
                isLoading={isLoading}
              />
              <MissingFieldsNotice
                missingFields={workflow.missingFields}
                stage={workflow.stage}
                displayMissingFields={displayMissingFields}
                needsLlmValidationReview={needsLlmValidationReview}
              />
              <WorkflowErrorNotice
                error={workflow.error}
                errorDetails={workflow.errorDetails}
              />
              <StartSimulationNotice
                canStartSimulation={canStartSimulation}
                isLoading={isLoading}
                isEditing={isEditing}
                onStartSimulation={onStartSimulation}
              />
              <ReadyNotice stage={workflow.stage} />
              </div>
            )}
          </div>
        </ScrollArea>

        <div className="shrink-0 border-t border-[var(--pfm-border,#e2e8f0)] bg-[var(--pfm-surface,#fff)] px-4 py-3 max-sm:px-3">
          <div className="mx-auto w-full max-w-[720px]">
          {globalError && !workflow.error && (
            <div className="pb-2">
              <ApiErrorNotice error={globalError} compact />
            </div>
          )}
          <ChatActionToolbar
            canStopJob={canStopJob}
            isStopJobDisabled={isStopJobDisabled}
            stopJobButtonTitle={stopJobButtonTitle}
            stopJobButtonLabel={stopJobButtonLabel}
            isCancelJobPending={isCancelJobPending}
            onStopWorkflow={onStopWorkflow}
            canShowOpenViz={canShowOpenViz}
            canOpenViz={canOpenViz}
            openVizButtonTitle={openVizButtonTitle}
            isBackendActionPending={isBackendActionPending}
            isOpenVizPending={isOpenVizPending}
            onOpenLatestResultVisualization={onOpenLatestResultVisualization}
            canCloseViz={canCloseViz}
            isCloseVizPending={isCloseVizPending}
            onCloseCurrentVisualization={onCloseCurrentVisualization}
          />
          <ChatInput
            input={input}
            isLoading={isLoading}
            onInputChange={onInputChange}
            onSendMessage={onSendMessage}
          />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
