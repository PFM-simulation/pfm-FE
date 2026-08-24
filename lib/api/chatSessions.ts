import { apiRequest, type ApiRequestOptions } from '../apiClient';
import { encodePathSegment, withQuery } from './http';

export const CHAT_MESSAGE_PROCESSING_STALE_MS = 10 * 60 * 1000;
const CHAT_MESSAGE_ACCEPT_TIMEOUT_MS = 30_000;

export type ChatSessionStatus = 'active' | 'closed';
export type MessageRole = 'user' | 'assistant' | 'system';
export type ChatMessageProcessingStatus = 'pending' | 'completed' | 'failed';
export type ChatSimulationDraftStatus =
  | 'draft'
  | 'ready'
  | 'queued'
  | 'running'
  | 'completed'
  | 'failed';

export interface ChatSessionSummary {
  sessionId: string;
  title: string;
  status: ChatSessionStatus;
  linkedSimulationId: string | null;
  createdAt: string;
  updatedAt: string;
}

export type ChatSessionDetail = ChatSessionSummary;

export interface ChatMessage {
  messageId: string;
  role: MessageRole;
  content: string;
  status: ChatMessageProcessingStatus;
  createdAt: string;
}

export type ChatMessageFeedbackType = 'LIKE' | 'DISLIKE';

export interface ChatMessageFeedback {
  feedbackId: string;
  messageId: string;
  raterAccountId: string;
  feedbackType: ChatMessageFeedbackType;
  createdAt: string;
  updatedAt: string;
}

export interface SaveChatMessageFeedbackBody {
  feedbackType: ChatMessageFeedbackType;
}

export interface CreateChatSessionBody {
  title: string;
}

export type CreateChatSessionResponse = ChatSessionDetail;

export interface UpdateChatSessionBody {
  title: string;
}

export type UpdateChatSessionResponse = ChatSessionDetail;

export type SimulationDraftUpdateFailureReason =
  | 'missing_current_param'
  | 'empty_current_param'
  | 'simulation_not_editable'
  | 'canonical_contract_downgrade'
  | 'unchanged_parameter_echo';

export interface SimulationDraftSummary {
  simulationId: string;
  status: ChatSimulationDraftStatus;
  requiresUserConfirmation: null;
  backendAction: null;
  duplicateDecision: null;
  duplicateSignature: null;
  duplicateCandidateCount?: number | null;
  matchedSimulationIds?: string[] | null;
  existingExperiment?: null;
  draftUpdateAllowed: boolean | null;
  draftUpdateFailureReason: SimulationDraftUpdateFailureReason | null;
}

export interface SendChatSessionMessageBody {
  content: string;
}

export interface SendChatSessionMessageResponse {
  userMessage: ChatMessage;
  assistantMessage: ChatMessage | null;
  simulationDraft: SimulationDraftSummary | null;
}

export function didChatMessageUpdateSimulationDraft(
  simulationDraft: SimulationDraftSummary | null | undefined,
): boolean {
  return simulationDraft?.draftUpdateAllowed === true;
}

export type SendChatSessionMessageRequestOptions = Partial<Pick<ApiRequestOptions, 'signal' | 'timeoutMs'>>;

export interface ListChatSessionsParams {
  title?: string;
  page?: number;
  size?: number;
}

export interface ListChatSessionsResponse {
  items: ChatSessionSummary[];
  page: number;
  size: number;
  total: number;
}

export interface ListChatSessionMessagesResponse {
  items: ChatMessage[];
}

const CHAT_MESSAGE_PROCESSING_STATUSES: ReadonlySet<ChatMessageProcessingStatus> =
  new Set(['pending', 'completed', 'failed']);
const CHAT_MESSAGE_ROLES: ReadonlySet<MessageRole> =
  new Set(['user', 'assistant', 'system']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function parseChatMessage(
  message: unknown,
  responseField: string,
  options: { missingStatusFallback?: ChatMessageProcessingStatus } = {},
): ChatMessage {
  if (!isRecord(message)) {
    throw new Error(`${responseField} must be a chat message object.`);
  }
  const messageId = message.messageId;
  const role = message.role;
  const content = message.content;
  // Some deployed legacy read-only history responses omit processing status.
  // Use a collection-level fallback only when surrounding rows prove that the
  // turn is terminal; POST responses and ambiguous trailing users stay strict.
  const status = message.status === undefined && options.missingStatusFallback
    ? options.missingStatusFallback
    : message.status;
  const createdAt = message.createdAt;
  if (typeof messageId !== 'string' || !messageId.trim()) {
    throw new Error(`${responseField}.messageId must be a non-empty string.`);
  }
  if (typeof role !== 'string' || !CHAT_MESSAGE_ROLES.has(role as MessageRole)) {
    throw new Error(`${responseField}.role is invalid.`);
  }
  if (typeof content !== 'string') {
    throw new Error(`${responseField}.content must be a string.`);
  }
  if (
    typeof status !== 'string'
    || !CHAT_MESSAGE_PROCESSING_STATUSES.has(status as ChatMessageProcessingStatus)
  ) {
    throw new Error(
      `${responseField}.status must be one of pending, completed, or failed.`,
    );
  }
  if (
    typeof createdAt !== 'string'
    || !createdAt.trim()
    || !Number.isFinite(Date.parse(createdAt))
  ) {
    throw new Error(`${responseField}.createdAt must be a valid date-time string.`);
  }
  return {
    messageId,
    role: role as MessageRole,
    content,
    status: status as ChatMessageProcessingStatus,
    createdAt,
  };
}

function inferLegacyHistoryStatus(
  items: unknown[],
  messageIndex: number,
): ChatMessageProcessingStatus | undefined {
  const message = items[messageIndex];
  if (!isRecord(message) || message.status !== undefined) return undefined;

  if (message.role === 'assistant' || message.role === 'system') {
    return 'completed';
  }
  if (message.role !== 'user') return undefined;

  // A later assistant or user row proves that this legacy user turn no longer
  // owns the active processing slot. A trailing user without status remains
  // ambiguous and must not be normalized to completed, which would stop polls.
  for (let index = messageIndex + 1; index < items.length; index += 1) {
    const nextMessage = items[index];
    if (!isRecord(nextMessage)) continue;
    if (nextMessage.role === 'assistant' || nextMessage.role === 'user') {
      return 'completed';
    }
  }

  return undefined;
}

function parseChatMessageListResponse(
  response: unknown,
): ListChatSessionMessagesResponse {
  if (!isRecord(response) || !Array.isArray(response.items)) {
    throw new Error('chat session messages response.items must be an array.');
  }
  const items = response.items;

  return {
    items: items.map((message, index) => (
      parseChatMessage(message, `items[${index}]`, {
        missingStatusFallback: inferLegacyHistoryStatus(items, index),
      })
    )),
  };
}

function parseSendChatMessageResponse(
  response: unknown,
): SendChatSessionMessageResponse {
  if (!isRecord(response)) {
    throw new Error('send chat message response must be an object.');
  }

  const userMessage = parseChatMessage(response.userMessage, 'userMessage');
  if (userMessage.role !== 'user') {
    throw new Error('userMessage.role must be user.');
  }
  if (!Object.prototype.hasOwnProperty.call(response, 'assistantMessage')) {
    throw new Error('assistantMessage must be present and may be null.');
  }

  const rawAssistantMessage = response.assistantMessage;
  const assistantMessage = rawAssistantMessage === null
    ? null
    : parseChatMessage(
      rawAssistantMessage,
      'assistantMessage',
    );
  if (assistantMessage !== null && assistantMessage.role !== 'assistant') {
    throw new Error('assistantMessage.role must be assistant.');
  }
  if (userMessage.status === 'pending' && assistantMessage !== null) {
    throw new Error('assistantMessage must be null while userMessage.status is pending.');
  }

  if (!Object.prototype.hasOwnProperty.call(response, 'simulationDraft')) {
    throw new Error('simulationDraft must be present and may be null.');
  }
  if (response.simulationDraft !== null && !isRecord(response.simulationDraft)) {
    throw new Error('simulationDraft must be an object or null.');
  }

  return {
    userMessage,
    assistantMessage,
    simulationDraft: response.simulationDraft as SimulationDraftSummary | null,
  };
}

export type LabResultDeletionStatus =
  | 'deleted'
  | 'no_outputs'
  | 'not_found'
  | 'no_lab_job';

export interface LabResultDeletion {
  jobId: string;
  labJobId: string | null;
  status: LabResultDeletionStatus;
  deleted: boolean;
  deletedFileCount: number;
  deletedBytes: number;
  message: string;
}

export interface DeleteChatSessionResponse {
  sessionId: string;
  status: 'deleted';
  deletedSessionCount: number;
  deletedMessageCount: number;
  deletedMessageFeedbackCount: number;
  deletedSimulationCount: number;
  deletedJobCount: number;
  deletedJobEventCount: number;
  deletedResultCount: number;
  deletedVisualizationCount: number;
  labResultDeletions: LabResultDeletion[];
}

export function listChatSessions(
  params: ListChatSessionsParams = {},
): Promise<ListChatSessionsResponse> {
  const title = params.title?.trim();
  return apiRequest<ListChatSessionsResponse>(withQuery('/api/v1/chat-sessions', {
    title,
    page: params.page,
    size: params.size,
  }), { cache: 'no-store' });
}

export function createChatSession(body: CreateChatSessionBody): Promise<CreateChatSessionResponse> {
  return apiRequest<CreateChatSessionResponse>('/api/v1/chat-sessions', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function getChatSession(sessionId: string): Promise<ChatSessionDetail> {
  return apiRequest<ChatSessionDetail>(
    `/api/v1/chat-sessions/${encodePathSegment(sessionId)}`,
    { cache: 'no-store' },
  );
}

export function getChatSessionMessages(
  sessionId: string,
): Promise<ListChatSessionMessagesResponse> {
  return apiRequest<unknown>(
    `/api/v1/chat-sessions/${encodePathSegment(sessionId)}/messages`,
    { cache: 'no-store' },
  ).then(parseChatMessageListResponse);
}

export function updateChatSession(
  sessionId: string,
  body: UpdateChatSessionBody,
): Promise<UpdateChatSessionResponse> {
  return apiRequest<UpdateChatSessionResponse>(`/api/v1/chat-sessions/${encodePathSegment(sessionId)}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export function sendChatSessionMessage(
  sessionId: string,
  body: SendChatSessionMessageBody,
  options: SendChatSessionMessageRequestOptions = {},
): Promise<SendChatSessionMessageResponse> {
  const requestOptions: ApiRequestOptions = {
    method: 'POST',
    body: JSON.stringify(body),
    // The endpoint only persists a pending message and returns 202. Worker
    // completion is observed through GET /messages polling, not this request.
    timeoutMs: options.timeoutMs ?? CHAT_MESSAGE_ACCEPT_TIMEOUT_MS,
  };
  if (options.signal) requestOptions.signal = options.signal;

  return apiRequest<unknown>(
    `/api/v1/chat-sessions/${encodePathSegment(sessionId)}/messages`,
    requestOptions,
  ).then(parseSendChatMessageResponse);
}

export function saveChatMessageFeedback(
  sessionId: string,
  messageId: string,
  body: SaveChatMessageFeedbackBody,
): Promise<ChatMessageFeedback> {
  return apiRequest<ChatMessageFeedback>(
    `/api/v1/chat-sessions/${encodePathSegment(sessionId)}/messages/${encodePathSegment(messageId)}/feedback`,
    {
      method: 'PUT',
      body: JSON.stringify(body),
    },
  );
}

export function deleteChatSession(
  sessionId: string,
): Promise<DeleteChatSessionResponse> {
  return apiRequest<DeleteChatSessionResponse>(`/api/v1/chat-sessions/${encodePathSegment(sessionId)}`, {
    method: 'DELETE',
  });
}
