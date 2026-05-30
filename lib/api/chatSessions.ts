import { apiRequest } from '../apiClient';

export type ChatSessionStatus = 'active' | 'closed';
export type MessageRole = 'user' | 'assistant' | 'system';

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
  const qs = new URLSearchParams();
  const title = params.title?.trim();

  if (title) qs.set('title', title);
  if (params.page) qs.set('page', String(params.page));
  if (params.size) qs.set('size', String(params.size));

  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiRequest(`/api/v1/chat-sessions${suffix}`);
}

export function getChatSession(sessionId: string): Promise<ChatSessionDetail> {
  return apiRequest(`/api/v1/chat-sessions/${sessionId}`);
}

export function getChatSessionMessages(
  sessionId: string,
): Promise<{ items: ChatMessage[] }> {
  return apiRequest(`/api/v1/chat-sessions/${sessionId}/messages`);
}

export function deleteChatSession(
  sessionId: string,
): Promise<DeleteChatSessionResponse> {
  return apiRequest(`/api/v1/chat-sessions/${sessionId}`, {
    method: 'DELETE',
  });
}
