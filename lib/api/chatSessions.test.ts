import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiRequest } from '../apiClient';
import {
  LLM_MESSAGE_REQUEST_TIMEOUT_MS,
  createChatSession,
  deleteChatSession,
  didChatMessageUpdateSimulationDraft,
  getChatSession,
  getChatSessionMessages,
  listChatSessions,
  saveChatMessageFeedback,
  sendChatSessionMessage,
  updateChatSession,
} from './chatSessions';

vi.mock('../apiClient', () => ({
  ApiError: class ApiError extends Error {},
  apiRequest: vi.fn(),
  authFetch: vi.fn(),
  getRequiredPfmApiBaseUrl: vi.fn(() => 'http://pfm.test'),
}));

describe('chatSessions API', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('lists chat sessions with trimmed title and pagination query', async () => {
    vi.mocked(apiRequest).mockResolvedValue({ items: [], page: 1, size: 20, total: 0 });

    await listChatSessions({ title: '  alpha beta  ', page: 1, size: 20 });

    expect(apiRequest).toHaveBeenCalledWith('/api/v1/chat-sessions?title=alpha+beta&page=1&size=20');
  });

  it('creates and updates chat sessions through DTO helpers', async () => {
    vi.mocked(apiRequest).mockResolvedValue({ sessionId: 'session-1' });

    await createChatSession({ title: 'New session' });
    await updateChatSession('session 1', { title: 'Updated' });

    expect(apiRequest).toHaveBeenNthCalledWith(1, '/api/v1/chat-sessions', {
      method: 'POST',
      body: JSON.stringify({ title: 'New session' }),
    });
    expect(apiRequest).toHaveBeenNthCalledWith(2, '/api/v1/chat-sessions/session%201', {
      method: 'PATCH',
      body: JSON.stringify({ title: 'Updated' }),
    });
  });

  it('gets a session and messages with encoded session id', async () => {
    vi.mocked(apiRequest).mockResolvedValue({ items: [] });

    await getChatSession('session/1');
    await getChatSessionMessages('session/1');

    expect(apiRequest).toHaveBeenNthCalledWith(1, '/api/v1/chat-sessions/session%2F1');
    expect(apiRequest).toHaveBeenNthCalledWith(2, '/api/v1/chat-sessions/session%2F1/messages');
  });

  it('sends a chat message through POST /messages helper', async () => {
    vi.mocked(apiRequest).mockResolvedValue({
      assistantMessage: { content: 'ok' },
      simulationDraft: null,
    });

    await sendChatSessionMessage('session 1', { content: 'hello' });

    expect(apiRequest).toHaveBeenCalledWith('/api/v1/chat-sessions/session%201/messages', {
      method: 'POST',
      body: JSON.stringify({ content: 'hello' }),
      timeoutMs: LLM_MESSAGE_REQUEST_TIMEOUT_MS,
    });
  });

  it('treats only an explicitly allowed LLM draft update as a server mutation', () => {
    expect(didChatMessageUpdateSimulationDraft({
      simulationId: 'simulation-1',
      status: 'ready',
      requiresUserConfirmation: null,
      backendAction: null,
      duplicateDecision: null,
      duplicateSignature: null,
      draftUpdateAllowed: true,
      draftUpdateFailureReason: null,
    })).toBe(true);

    for (const draftUpdateFailureReason of [
      'missing_current_param',
      'empty_current_param',
      'simulation_not_editable',
      'canonical_contract_downgrade',
      'unchanged_parameter_echo',
    ] as const) {
      expect(didChatMessageUpdateSimulationDraft({
        simulationId: 'simulation-1',
        status: 'ready',
        requiresUserConfirmation: null,
        backendAction: null,
        duplicateDecision: null,
        duplicateSignature: null,
        draftUpdateAllowed: false,
        draftUpdateFailureReason,
      })).toBe(false);
    }
  });

  it('saves assistant message feedback with encoded session and message ids', async () => {
    vi.mocked(apiRequest).mockResolvedValue({
      feedbackId: 'feedback-1',
      messageId: 'message 1',
      raterAccountId: 'account-1',
      feedbackType: 'LIKE',
      createdAt: '2026-07-11T12:30:00Z',
      updatedAt: '2026-07-11T12:30:00Z',
    });

    await saveChatMessageFeedback('session/1', 'message 1', { feedbackType: 'LIKE' });

    expect(apiRequest).toHaveBeenCalledWith(
      '/api/v1/chat-sessions/session%2F1/messages/message%201/feedback',
      {
        method: 'PUT',
        body: JSON.stringify({ feedbackType: 'LIKE' }),
      },
    );
  });

  it('allows the LLM message timeout to be overridden by callers that own cancellation', async () => {
    vi.mocked(apiRequest).mockResolvedValue({
      assistantMessage: null,
      simulationDraft: null,
    });

    const controller = new AbortController();
    await sendChatSessionMessage('session 1', { content: 'hello' }, {
      signal: controller.signal,
      timeoutMs: 1_000,
    });

    expect(apiRequest).toHaveBeenCalledWith('/api/v1/chat-sessions/session%201/messages', {
      method: 'POST',
      body: JSON.stringify({ content: 'hello' }),
      signal: controller.signal,
      timeoutMs: 1_000,
    });
  });

  it('deletes a chat session with encoded id', async () => {
    const response = {
      sessionId: 'session-1',
      status: 'deleted',
      deletedSessionCount: 1,
      deletedMessageCount: 2,
      deletedSimulationCount: 1,
      deletedJobCount: 0,
      deletedJobEventCount: 0,
      deletedResultCount: 0,
      deletedVisualizationCount: 0,
      labResultDeletions: [],
    };
    vi.mocked(apiRequest).mockResolvedValue(response);

    await expect(deleteChatSession('session/1')).resolves.toBe(response);

    expect(apiRequest).toHaveBeenCalledWith('/api/v1/chat-sessions/session%2F1', {
      method: 'DELETE',
    });
  });
});
