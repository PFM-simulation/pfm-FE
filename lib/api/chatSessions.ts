import { apiRequest, type ApiRequestOptions } from '../apiClient';
import { encodePathSegment, withQuery } from './http';
import { parseChatImages, type ChatImage } from './chatImages';
import { notifyChatImagesDeleted } from '../chatImageEvents';
import { parseAnalysisEvidenceReceipt, type AnalysisEvidenceReceipt } from './analysisEvidence';
import { parseParameterEvidenceReceipt, type ParameterEvidenceReceipt, type ReferenceSelection } from './parameterEvidence';
import type { ResearchSelection } from './researchInputs';
import { parseResearchEvidenceReceipt, type ResearchEvidenceReceipt } from './researchEvidence';
import { parseResearchDraftReviewReceipt, type ResearchDraftReviewReceipt, type ResearchDraftReviewRequest } from './researchDraftReview';

export const CHAT_MESSAGE_PROCESSING_STALE_MS = 10 * 60 * 1000;
const CHAT_MESSAGE_ACCEPT_TIMEOUT_MS = 30_000;

/** The message POST was never attempted; retrying cannot duplicate a message. */
export class ChatMessageNotSubmittedError extends Error {
  constructor(readonly cause: unknown) {
    super('채팅 전송 전 확인 단계에서 요청이 중단되었습니다.');
    this.name = 'ChatMessageNotSubmittedError';
  }
}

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
  analysisEvidence?: AnalysisEvidenceReceipt;
  parameterEvidence?: ParameterEvidenceReceipt;
  researchEvidence?: ResearchEvidenceReceipt;
  researchDraftReview?: ResearchDraftReviewReceipt;
  messageId: string;
  role: MessageRole;
  content: string;
  status: ChatMessageProcessingStatus;
  createdAt: string;
  images?: ChatImage[];
  /** API-authored receipt, present only after a completed assistant applied input. */
  simulationDraft?: SimulationDraftSummary | null;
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
  requiresUserConfirmation: boolean | null;
  backendAction: 'UPDATE_DRAFT' | null;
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
  resultContext?: import('./resultAnalysis').ResultRenderedFrame;
  referenceSelection?: ReferenceSelection;
  researchSelection?: ResearchSelection;
  researchDraftReview?: ResearchDraftReviewRequest;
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

export type ListChatSessionsRequestOptions = Partial<Pick<ApiRequestOptions, 'signal'>>;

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

/** Ignore unusable optional receipts without hiding the original chat text. */
export function parseAppliedSimulationDraftReceipt(value: unknown): SimulationDraftSummary | null {
  if (!isRecord(value)
    || typeof value.simulationId !== 'string' || !value.simulationId.trim()
    || !['draft', 'ready', 'queued', 'running', 'completed', 'failed'].includes(String(value.status))
    || value.backendAction !== 'UPDATE_DRAFT'
    || value.draftUpdateAllowed !== true
    || value.requiresUserConfirmation !== false) return null;
  return {
    simulationId: value.simulationId, status: value.status as ChatSimulationDraftStatus,
    backendAction: 'UPDATE_DRAFT', draftUpdateAllowed: true, requiresUserConfirmation: false,
    duplicateDecision: null, duplicateSignature: null, existingExperiment: null,
    draftUpdateFailureReason: null,
  };
}

function parseChatMessage(
  message: unknown,
  responseField: string,
): ChatMessage {
  if (!isRecord(message)) {
    throw new Error(`${responseField} must be a chat message object.`);
  }
  const messageId = message.messageId;
  const role = message.role;
  const content = message.content;
  const status = message.status;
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
    images: parseChatImages(message.images, `${responseField}.images`),
    ...(role === 'assistant' && status === 'completed' && parseAnalysisEvidenceReceipt(message.analysisEvidence)
      ? { analysisEvidence: parseAnalysisEvidenceReceipt(message.analysisEvidence) } : {}),
    ...(role === 'assistant' && status === 'completed' && parseParameterEvidenceReceipt(message.parameterEvidence)
      ? { parameterEvidence: parseParameterEvidenceReceipt(message.parameterEvidence) } : {}),
    ...(role === 'assistant' && status === 'completed' && parseResearchEvidenceReceipt(message.researchEvidence)
      ? { researchEvidence: parseResearchEvidenceReceipt(message.researchEvidence) } : {}),
    ...(role === 'assistant' && status === 'completed' && parseResearchDraftReviewReceipt(message.researchDraftReview)
      ? { researchDraftReview: parseResearchDraftReviewReceipt(message.researchDraftReview) } : {}),
    ...(message.simulationDraft === undefined ? {} : { simulationDraft: role === 'assistant' && status === 'completed'
      ? parseAppliedSimulationDraftReceipt(message.simulationDraft) : null }),
  };
}

function parseChatMessageListResponse(
  response: unknown,
): ListChatSessionMessagesResponse {
  if (!isRecord(response) || !Array.isArray(response.items)) {
    throw new Error('chat session messages response.items must be an array.');
  }
  return {
    items: response.items.map((message, index) => (
      parseChatMessage(message, `items[${index}]`)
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
  if (assistantMessage !== null && assistantMessage.status !== 'completed') {
    throw new Error('assistantMessage.status must be completed when the message is present.');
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
  if (userMessage.status === 'pending' && response.simulationDraft !== null) {
    throw new Error('simulationDraft must be null while userMessage.status is pending.');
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

export type ChatSessionDeletionType = 'soft' | 'hard';

export interface LabResultDeletion {
  jobId: string;
  labJobId: string | null;
  status: LabResultDeletionStatus;
  deleted: boolean;
  deletedFileCount: number;
  deletedBytes: number;
  message: string;
}

interface DeleteChatSessionResponseBase {
  sessionId: string;
  deletedSessionCount: number;
  deletedMessageCount: number;
  deletedMessageFeedbackCount: number;
  deletedSimulationCount: number;
  deletedJobCount: number;
  deletedJobEventCount: number;
  deletedResultCount: number;
  labResultDeletions: LabResultDeletion[];
}

export interface SoftDeleteChatSessionResponse
  extends DeleteChatSessionResponseBase {
  status: 'soft_deleted';
}

export interface HardDeleteChatSessionResponse
  extends DeleteChatSessionResponseBase {
  status: 'deleted';
}

export type DeleteChatSessionResponse =
  | SoftDeleteChatSessionResponse
  | HardDeleteChatSessionResponse;

export function listChatSessions(
  params: ListChatSessionsParams = {},
  options: ListChatSessionsRequestOptions = {},
): Promise<ListChatSessionsResponse> {
  const title = params.title?.trim();
  return apiRequest<ListChatSessionsResponse>(withQuery('/api/v1/chat-sessions', {
    title,
    page: params.page,
    size: params.size,
  }), {
    ...options,
    cache: 'no-store',
  });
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

export async function sendChatSessionMessage(
  sessionId: string,
  body: SendChatSessionMessageBody,
  options: SendChatSessionMessageRequestOptions = {},
): Promise<SendChatSessionMessageResponse> {
  if ([body.resultContext, body.referenceSelection, body.researchSelection, body.researchDraftReview].filter(Boolean).length > 1) {
    throw new ChatMessageNotSubmittedError(new Error('Result context and source selections are mutually exclusive.'));
  }
  if (body.researchDraftReview) {
    try {
      const { verifyResearchDraftReview } = await import('./researchDraftReview');
      await verifyResearchDraftReview(sessionId, body.researchDraftReview, options.signal);
    } catch (error) {
      throw new ChatMessageNotSubmittedError(error);
    }
  }
  if (body.researchSelection) {
    try {
      const { verifyResearchSelection } = await import('./researchInputs');
      await verifyResearchSelection(sessionId, body.researchSelection, options.signal);
    } catch (error) {
      throw new ChatMessageNotSubmittedError(error);
    }
  }
  if (body.resultContext) {
    // A preflight acknowledgment prevents an older API from silently ignoring
    // the new context and routing a result question into parameter generation.
    try {
      const { verifyResultChatContext } = await import('./resultAnalysis');
      await verifyResultChatContext(sessionId, body.resultContext, options.signal);
    } catch (error) {
      throw new ChatMessageNotSubmittedError(error);
    }
  }
  const requestOptions: ApiRequestOptions = {
    method: 'POST',
    body: JSON.stringify(body),
    // Result-context requests first classify intent, then persist a frozen
    // read-only plan. Numerical work remains asynchronous.
    timeoutMs: options.timeoutMs ?? (body.resultContext ? 180_000 : CHAT_MESSAGE_ACCEPT_TIMEOUT_MS),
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
  deletionType: ChatSessionDeletionType,
): Promise<DeleteChatSessionResponse> {
  return apiRequest<DeleteChatSessionResponse>(withQuery(
    `/api/v1/chat-sessions/${encodePathSegment(sessionId)}`,
    { deletionType },
  ), {
    method: 'DELETE',
  }).then((response) => {
    const expectedStatus = deletionType === 'soft' ? 'soft_deleted' : 'deleted';
    if (response.status !== expectedStatus) {
      throw new Error(
        `chat session ${deletionType} deletion response.status must be ${expectedStatus}.`,
      );
    }
    notifyChatImagesDeleted(sessionId);
    return response;
  });
}
