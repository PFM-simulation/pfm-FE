import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiRequest } from '../apiClient';
import { deleteChatSession } from './chatSessions';

vi.mock('../apiClient', () => ({
  apiRequest: vi.fn(),
}));

describe('chatSessions API', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('deletes a chat session with DELETE /api/v1/chat-sessions/{id}', async () => {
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

    await expect(deleteChatSession('session-1')).resolves.toBe(response);

    expect(apiRequest).toHaveBeenCalledWith('/api/v1/chat-sessions/session-1', {
      method: 'DELETE',
    });
  });
});
