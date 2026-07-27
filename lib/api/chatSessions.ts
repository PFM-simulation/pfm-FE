import { apiRequest, type ApiRequestOptions } from '../apiClient';
import { encodePathSegment, withQuery } from './http';

export const LLM_MESSAGE_REQUEST_TIMEOUT_MS = 10 * 60 * 1000;

export type ChatSessionStatus = 'active' | 'closed';
export type MessageRole = 'user' | 'assistant' | 'system';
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

export type SendChatSessionMessageRequestOptions = Pick<ApiRequestOptions, 'signal' | 'timeoutMs'>;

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
  upstreamResponse: Record<string, unknown> | null;
}

export interface DeleteChatSessionResponse {
  sessionId: string;
  status: 'deleted';
  deletedSessionCount: number;
  deletedMessageCount: number;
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
  }));
}

export function createChatSession(body: CreateChatSessionBody): Promise<CreateChatSessionResponse> {
  return apiRequest<CreateChatSessionResponse>('/api/v1/chat-sessions', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function getChatSession(sessionId: string): Promise<ChatSessionDetail> {
  return apiRequest<ChatSessionDetail>(`/api/v1/chat-sessions/${encodePathSegment(sessionId)}`);
}

export function getChatSessionMessages(
  sessionId: string,
): Promise<ListChatSessionMessagesResponse> {
  return apiRequest<ListChatSessionMessagesResponse>(`/api/v1/chat-sessions/${encodePathSegment(sessionId)}/messages`);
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
    timeoutMs: options.timeoutMs ?? LLM_MESSAGE_REQUEST_TIMEOUT_MS,
  };
  if (options.signal) requestOptions.signal = options.signal;

  return apiRequest<SendChatSessionMessageResponse>(
    `/api/v1/chat-sessions/${encodePathSegment(sessionId)}/messages`,
    requestOptions,
  );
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
