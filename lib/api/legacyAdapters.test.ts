import { beforeEach, describe, expect, it, vi } from 'vitest';

import { LegacyAiChatError, askLegacySimulationAssistant } from './legacyAiChat';

function fetchMock() {
  return vi.mocked(global.fetch);
}

describe('legacy simulation adapters', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.stubGlobal('fetch', vi.fn());
  });

  it('runs a legacy simulation through the configured backend endpoint', async () => {
    vi.stubEnv('NEXT_PUBLIC_BACKEND_URL', 'https://legacy.example.com/');
    vi.resetModules();
    const { runLegacySimulation } = await import('./legacySimulation');
    fetchMock().mockResolvedValue(new Response(JSON.stringify({ task_id: 'task-1' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }));

    await expect(runLegacySimulation({ simulation_type: 'grain_shrinkage' }))
      .resolves.toEqual({ taskId: 'task-1' });

    expect(fetchMock()).toHaveBeenCalledWith(
      'https://legacy.example.com/api/run-simulation',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ simulation_type: 'grain_shrinkage' }),
      }),
    );
  });

  it('builds legacy simulation status WebSocket URLs without component-side string assembly', async () => {
    vi.stubEnv('NEXT_PUBLIC_BACKEND_URL', 'https://legacy.example.com/');
    vi.resetModules();
    const { createLegacySimulationStatusWebSocketUrl } = await import('./legacySimulation');

    expect(createLegacySimulationStatusWebSocketUrl('task 1'))
      .toBe('wss://legacy.example.com/api/ws/status/task%201');
  });
});

describe('legacy AI chat adapter', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.stubGlobal('fetch', vi.fn());
  });

  it('calls the serverless chat route and normalizes missing reasoning to null', async () => {
    fetchMock().mockResolvedValue(new Response(JSON.stringify({
      simulation_type: 'grain_shrinkage',
      params: { im: 100 },
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }));

    await expect(askLegacySimulationAssistant('simulate grain shrinkage'))
      .resolves.toEqual({
        simulation_type: 'grain_shrinkage',
        params: { im: 100 },
        reasoning: null,
      });

    expect(fetchMock()).toHaveBeenCalledWith('/api/chat', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ message: 'simulate grain shrinkage' }),
    }));
  });

  it('throws normalized errors from the serverless chat envelope', async () => {
    fetchMock().mockResolvedValue(new Response(JSON.stringify({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Message must be a non-empty string.',
        details: { field: 'message' },
      },
    }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    }));

    await expect(askLegacySimulationAssistant(''))
      .rejects.toMatchObject({
        name: 'LegacyAiChatError',
        code: 'VALIDATION_ERROR',
        status: 400,
        details: { field: 'message' },
      });
  });

  it('keeps legacy string error bodies readable during rollout', async () => {
    fetchMock().mockResolvedValue(new Response(JSON.stringify({
      error: 'AI Processing Failed',
      details: 'model returned invalid JSON',
    }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    }));

    await expect(askLegacySimulationAssistant('simulate grain shrinkage'))
      .rejects.toEqual(expect.objectContaining({
        name: 'LegacyAiChatError',
        code: 'UNKNOWN_ERROR',
        message: 'AI Processing Failed',
        status: 500,
        details: { legacyDetails: 'model returned invalid JSON' },
      }));
  });

  it('rejects non-object success payloads from the serverless chat route', async () => {
    fetchMock().mockResolvedValue(new Response(JSON.stringify(['not', 'an', 'object']), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }));

    await expect(askLegacySimulationAssistant('simulate grain shrinkage'))
      .rejects.toBeInstanceOf(LegacyAiChatError);
  });
});
