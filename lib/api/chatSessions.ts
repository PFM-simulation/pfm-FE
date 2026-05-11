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

export function listChatSessions(): Promise<{ items: ChatSessionSummary[] }> {
  return apiRequest('/api/v1/chat-sessions');
}

export function getChatSession(sessionId: string): Promise<ChatSessionDetail> {
  return apiRequest(`/api/v1/chat-sessions/${sessionId}`);
}

export function getChatSessionMessages(
  sessionId: string,
): Promise<{ items: ChatMessage[] }> {
  return apiRequest(`/api/v1/chat-sessions/${sessionId}/messages`);
}
