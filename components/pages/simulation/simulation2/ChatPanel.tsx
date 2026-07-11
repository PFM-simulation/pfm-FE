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

const CHAT_TEXTAREA_MIN_HEIGHT = 45;
const CHAT_TEXTAREA_MAX_ROWS = 8;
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
  const maxHeight = (lineHeight * CHAT_TEXTAREA_MAX_ROWS) + verticalPadding + verticalBorder;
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
    <CardHeader className="shrink-0 border-b px-3 py-2 max-md:px-2 max-md:py-1.5">
      <div className="space-y-1">
        <div className="flex min-w-0 items-center justify-between gap-2">
          <CardTitle className="flex min-w-0 flex-1 items-center gap-2 text-sm max-md:text-xs">
            <Bot className="h-5 w-5 shrink-0 text-primary max-md:h-4 max-md:w-4" />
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
                  className="h-8 min-w-0 text-sm max-md:h-7 max-md:text-xs"
                  maxLength={CHAT_SESSION_TITLE_MAX_LENGTH}
                  aria-label={t('simulation2.chat.titleAria')}
                  disabled={pendingAction === 'rename'}
                />
                <Button
                  type="submit"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 shrink-0"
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
                  className="h-8 w-8 shrink-0"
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
                className="h-8 w-8 text-muted-foreground hover:text-primary max-md:h-7 max-md:w-7"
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
                className="h-8 w-8 text-muted-foreground hover:text-destructive max-md:h-7 max-md:w-7"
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
          <p role="alert" className="pl-7 text-[11px] text-destructive">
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
    <div className="space-y-3 max-md:space-y-2">
      <div className="flex gap-3 justify-start max-md:gap-2">
        <div className="h-7 w-7 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0 max-md:h-6 max-md:w-6">
          <Bot className="h-3.5 w-3.5 text-primary max-md:h-3 max-md:w-3" />
        </div>
        <div className="max-w-[92%] rounded-lg border bg-muted px-4 py-2 max-md:px-3">
          <p className="break-words whitespace-pre-wrap text-sm font-medium text-foreground max-md:text-xs">
            {t('simulation2.chat.greetingPrefix')} {displayNickname}! {t('simulation2.chat.greetingSuffix')}
          </p>
        </div>
      </div>
      <div className="grid max-w-[560px] gap-2 pl-10 max-md:pl-8 max-sm:pl-0">
        {examplePrompts.map((prompt, index) => (
          <Button
            key={index}
            variant="outline"
            size="sm"
            className="h-auto justify-start whitespace-normal px-3 py-2 text-left text-xs leading-relaxed"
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
          className="h-6 px-2 text-[11px]"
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
          className="h-6 px-2 text-[11px]"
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
              className="text-[11px] text-muted-foreground italic text-center py-1.5 px-3"
            >
              {messageText}
            </div>
          );
        }

        return (
          <div key={messageKey} className={`flex gap-3 max-md:gap-2 ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            {message.role === 'assistant' && (
              <div className="h-7 w-7 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0 max-md:h-6 max-md:w-6">
                <Bot className="h-3.5 w-3.5 text-primary max-md:h-3 max-md:w-3" />
              </div>
            )}
            <div className={`rounded-lg px-4 py-2 max-md:px-3 ${
              message.role === 'user'
                ? 'max-w-[85%] bg-primary text-primary-foreground'
                : 'max-w-[92%] border bg-muted'
            }`}>
              {message.role === 'assistant' ? (
                <MarkdownMessage content={messageText} />
              ) : (
                <p className="break-words whitespace-pre-wrap text-sm max-md:text-xs">{messageText}</p>
              )}
              {canShowFeedback && (
                <AssistantMessageFeedbackControls
                  sessionId={sessionId}
                  messageId={message.id as string}
                />
              )}
              <span className="mt-1 block text-[10px] opacity-60 max-md:text-[9px]">
                {message.timestamp.toLocaleTimeString()}
              </span>
            </div>
            {message.role === 'user' && (
              <div className="h-7 w-7 rounded-full bg-primary flex items-center justify-center flex-shrink-0 max-md:h-6 max-md:w-6">
                <User className="h-3.5 w-3.5 text-primary-foreground max-md:h-3 max-md:w-3" />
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
    <div className="flex gap-3 justify-start max-md:gap-2" role="status" aria-live="polite">
      <div className="h-7 w-7 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0 max-md:h-6 max-md:w-6">
        <Bot className="h-3.5 w-3.5 text-primary max-md:h-3 max-md:w-3" />
      </div>
      <div className="max-w-[92%] rounded-lg border border-primary/15 bg-muted px-4 py-2.5 max-md:px-3">
        <div className="flex items-center gap-2 text-sm text-muted-foreground max-md:text-xs">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-primary flex-shrink-0" />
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
    <div className="flex gap-3 justify-start max-md:gap-2">
      <div className="h-7 w-7 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0 max-md:h-6 max-md:w-6">
        <Bot className="h-3.5 w-3.5 text-primary max-md:h-3 max-md:w-3" />
      </div>
      <div className="max-w-[85%] rounded-lg bg-muted px-4 py-2 max-md:px-3">
        <div className="space-y-1">
          {events.slice(-5).map((event) => {
            const isFailed = event.type?.toLowerCase().includes('fail');
            return (
              <div key={getJobEventKey(event)} className="flex items-center gap-2 text-xs text-muted-foreground max-md:gap-1.5 max-md:text-[10px]">
                {isFailed
                  ? <AlertCircle className="h-3 w-3 text-red-500 flex-shrink-0 max-md:h-2.5 max-md:w-2.5" />
                  : <CheckCircle2 className="h-3 w-3 text-green-500 flex-shrink-0 max-md:h-2.5 max-md:w-2.5" />
                }
                <span className={`break-words ${isFailed ? 'text-red-500' : ''}`}>{typeof event.message === 'string' ? event.message : JSON.stringify(event.message)}</span>
              </div>
            );
          })}
          {isLoading && (
            <div className="flex items-center gap-2 text-xs text-primary max-md:gap-1.5 max-md:text-[10px]">
              <Loader2 className="h-3 w-3 animate-spin flex-shrink-0 max-md:h-2.5 max-md:w-2.5" />
              <span className="break-words">{currentStep}</span>
            </div>
          )}
        </div>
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
    <div className="flex gap-3 justify-start max-md:gap-2">
      <div className="h-7 w-7 rounded-full bg-amber-500/10 flex items-center justify-center flex-shrink-0 max-md:h-6 max-md:w-6">
        <HelpCircle className="h-3.5 w-3.5 text-amber-500 max-md:h-3 max-md:w-3" />
      </div>
      <div className="max-w-[85%] rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 dark:border-amber-800 dark:bg-amber-950/20 max-md:px-3">
        <p className="mb-2 text-xs font-medium text-amber-700 dark:text-amber-400 max-md:text-[10px]">
          {needsLlmValidationReview && displayMissingFields.length === 0
            ? '파라미터 값 검토가 필요합니다'
            : '파라미터 검토가 필요합니다'}
        </p>
        {displayMissingFields.length > 0 && (
          <p className="text-xs text-amber-800 dark:text-amber-300 max-md:text-[10px]">
            누락된 파라미터: {displayMissingFields.join(', ')}
          </p>
        )}
        <p className="mt-2 text-[10px] text-amber-500 dark:text-amber-600 max-md:text-[9px]">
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
      <div className="flex gap-3 justify-start max-md:gap-2">
        <div className="h-7 w-7 rounded-full bg-destructive/10 flex items-center justify-center flex-shrink-0 max-md:h-6 max-md:w-6">
          <AlertCircle className="h-3.5 w-3.5 text-destructive max-md:h-3 max-md:w-3" />
        </div>
        <div className="max-w-[92%] flex-1">
          <ApiErrorNotice error={errorDetails} showDetails compact />
        </div>
      </div>
    );
  }

  if (!error) return null;

  return (
    <div className="flex gap-3 justify-start max-md:gap-2">
      <div className="h-7 w-7 rounded-full bg-destructive/10 flex items-center justify-center flex-shrink-0 max-md:h-6 max-md:w-6">
        <AlertCircle className="h-3.5 w-3.5 text-destructive max-md:h-3 max-md:w-3" />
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
    <div className="flex gap-3 justify-start max-md:gap-2">
      <div className="h-7 w-7 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0 max-md:h-6 max-md:w-6">
        <Play className="h-3.5 w-3.5 text-primary max-md:h-3 max-md:w-3" />
      </div>
      <div className="max-w-[85%] rounded-lg border border-primary/20 bg-primary/5 px-4 py-2.5 max-md:px-3">
        <p className="mb-2 text-xs font-medium text-primary max-md:text-[10px]">
          {t('simulation2.chat.startNoticeTitle')}
        </p>
        <p className="mb-2 text-xs text-muted-foreground max-md:text-[10px]">
          {t('simulation2.chat.startNoticeDescription')}
        </p>
        <Button
          size="sm"
          className="h-8 text-xs"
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
    <div className="flex gap-3 justify-start max-md:gap-2">
      <div className="h-7 w-7 rounded-full bg-green-500/10 flex items-center justify-center flex-shrink-0 max-md:h-6 max-md:w-6">
        <CheckCircle2 className="h-3.5 w-3.5 text-green-500 max-md:h-3 max-md:w-3" />
      </div>
      <div className="max-w-[85%] rounded-lg border border-green-200 bg-green-50 px-4 py-2 dark:border-green-800 dark:bg-green-950/20 max-md:px-3">
        <p className="mb-1 text-xs font-medium text-green-700 dark:text-green-400 max-md:text-[10px]">{t('simulation2.chat.simulationCompleted')}!</p>
        <p className="text-xs text-muted-foreground max-md:text-[10px]">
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
    <div className="flex flex-wrap gap-1.5 mb-2">
      {canStopJob && (
        <Button
          onClick={() => void onStopWorkflow()}
          variant="destructive"
          size="sm"
          className="h-8 text-xs max-md:text-[11px]"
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
          className={`h-8 text-xs max-md:text-[11px] ${canOpenViz && !isBackendActionPending ? '' : 'cursor-not-allowed opacity-60'}`}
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
          className="h-8 text-xs max-md:text-[11px]"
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
    <div className="flex gap-2 items-end">
      <Textarea
        ref={textareaRef}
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
        className="h-[45px] min-h-[45px] resize-none overflow-hidden text-sm [@media(pointer:coarse)]:text-xs"
        disabled={isLoading}
      />
      <Button
        onClick={() => void onSendMessage()}
        disabled={!input.trim() || isLoading}
        size={null}
        className="h-[45px] w-[45px] flex-shrink-0 p-0 [&_svg]:h-5 [&_svg]:w-5 [@media(pointer:coarse)]:h-[80px] [@media(pointer:coarse)]:w-[80px] [@media(pointer:coarse)]:[&_svg]:h-6 [@media(pointer:coarse)]:[&_svg]:w-6"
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
    <Card className={`flex min-h-0 flex-col overflow-hidden ${className}`}>
      <ChatPanelHeader
        currentSession={currentSession}
        onDeletedSession={onDeletedSession}
        onRenamedSession={onRenamedSession}
        isBackendActionPending={isBackendActionPending}
      />

      <CardContent className="flex min-h-0 flex-1 flex-col p-0">
        <ScrollArea
          ref={chatScrollRef}
          className="min-h-0 flex-1 p-4 max-md:p-3"
        >
          {messages.length === 0 && !isWorkflowActive ? (
            <EmptyChatState
              displayNickname={displayNickname}
              examplePrompts={examplePrompts}
              isLoading={isLoading}
              onSendMessage={onSendMessage}
            />
          ) : (
            <div className="space-y-3 max-md:space-y-2">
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
        </ScrollArea>

        <div className="shrink-0 border-t border-slate-200 px-3 pb-1 pt-3 max-md:px-2 max-md:pt-2">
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
      </CardContent>
    </Card>
  );
}
