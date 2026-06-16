import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import PFMSimulationPage from './PFMSimulationPage';

vi.mock('@/components/ui/scroll-area', async () => {
  const React = await vi.importActual<typeof import('react')>('react');

  return {
    ScrollArea: React.forwardRef<HTMLDivElement, { children: ReactNode }>(
      ({ children }, ref) => <div ref={ref}>{children}</div>,
    ),
    scrollScrollAreaToBottom: vi.fn(),
  };
});

function jsonResponse(body: unknown, init: ResponseInit = {}) {
  return new Response(JSON.stringify(body), {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init.headers as Record<string, string> | undefined),
    },
  });
}

function fetchMock() {
  return vi.mocked(global.fetch);
}

async function flushAsync(times = 10) {
  await act(async () => {
    for (let i = 0; i < times; i += 1) {
      await Promise.resolve();
    }
  });
}

class MockWebSocket {
  onopen: (() => void) | null = null;
  onmessage: ((event: MessageEvent) => void) | null = null;
  onclose: ((event: CloseEvent) => void) | null = null;
  onerror: (() => void) | null = null;
  readonly url: string;

  constructor(url: string) {
    this.url = url;
  }

  close() {
    this.onclose?.({ code: 1000 } as CloseEvent);
  }
}

describe('PFMSimulationPage ParaView Trame viewer', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.restoreAllMocks();
    sessionStorage.clear();
    sessionStorage.setItem('access_token', 'access-token');
    global.fetch = vi.fn();
    vi.stubGlobal('WebSocket', MockWebSocket);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('enables visualization after a completed result and opens the server viewerUrl', async () => {
    fetchMock().mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method || 'GET';

      if (url.includes('/api/v1/chat-sessions') && !url.includes('/messages')) {
        return jsonResponse({ sessionId: 'session-1' });
      }
      if (url.includes('/api/v1/chat-sessions/session-1/messages')) {
        return jsonResponse({
          assistantMessage: { content: 'Created simulation draft' },
          simulationDraft: { simulationId: 'sim-1', status: 'draft' },
        });
      }
      if (url.includes('/api/v1/simulations/sim-1/jobs') && method === 'POST') {
        return jsonResponse({ jobId: 'job-1', status: 'submitted' });
      }
      if (url.includes('/api/v1/jobs/job-1')) {
        return jsonResponse({
          jobId: 'job-1',
          simulationId: 'sim-1',
          status: 'running',
          progress: 35,
          currentStep: 'Solving',
          errorMessage: null,
        });
      }
      if (url.includes('/api/v1/simulations/sim-1/results')) {
        return jsonResponse({
          items: [{ resultId: 'result-1', jobId: 'job-1', status: 'completed', createdAt: '2026-06-07T00:00:00Z' }],
        });
      }
      if (url.includes('/api/v1/results/result-1/fields')) {
        return jsonResponse({
          resultId: 'result-1',
          fields: ['FE', 'phase'],
          items: [],
          totalFiles: null,
          totalSizeBytes: null,
          catalogStatus: 'live',
        });
      }
      if (url.includes('/api/v1/results/result-1/visualizations') && method === 'POST') {
        return jsonResponse({
          visualizationId: 'viz-1',
          resultId: 'result-1',
          status: 'created',
          viewerUrl: 'https://viewer.test/viz-1',
          websocketUrl: 'wss://viewer.test/ws',
          createdAt: '2026-06-07T00:01:00Z',
        }, { status: 201 });
      }
      if (url.includes('/api/v1/visualizations/viz-1')) {
        return jsonResponse({
          visualizationId: 'viz-1',
          resultId: 'result-1',
          status: 'active',
          viewerUrl: 'https://viewer.test/viz-1',
          websocketUrl: 'wss://viewer.test/ws',
          fieldsAvailable: ['FE', 'phase'],
          currentTimestep: 10,
          totalTimesteps: 200,
        });
      }

      return jsonResponse({});
    });

    render(<PFMSimulationPage />);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /시뮬레이션 시작/ }));
    });
    await flushAsync();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    await flushAsync();

    expect(screen.getByRole('button', { name: /시각화 열기/ })).not.toBeDisabled();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /시각화 열기/ }));
    });
    await flushAsync();

    const iframe = screen.getByTitle('PFM ParaView Trame viewer');
    expect(iframe).toHaveAttribute('src', 'https://viewer.test/viz-1');

    const createCall = fetchMock().mock.calls.find(([url]) =>
      String(url).includes('/api/v1/results/result-1/visualizations'),
    );
    expect(JSON.parse(createCall?.[1]?.body as string)).toEqual({
      field: 'phase',
      colormap: 'coolwarm',
      viewAngle: 'xz',
    });
  });

  it('shows the screenshot fallback when the visualization response has no viewerUrl', async () => {
    fetchMock().mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method || 'GET';

      if (url.includes('/api/v1/chat-sessions') && !url.includes('/messages')) {
        return jsonResponse({ sessionId: 'session-1' });
      }
      if (url.includes('/api/v1/chat-sessions/session-1/messages')) {
        return jsonResponse({
          assistantMessage: { content: 'Created simulation draft' },
          simulationDraft: { simulationId: 'sim-1', status: 'draft' },
        });
      }
      if (url.includes('/api/v1/simulations/sim-1/jobs') && method === 'POST') {
        return jsonResponse({ jobId: 'job-1', status: 'submitted' });
      }
      if (url.includes('/api/v1/jobs/job-1')) {
        return jsonResponse({
          jobId: 'job-1',
          simulationId: 'sim-1',
          status: 'running',
          progress: 35,
          currentStep: 'Solving',
          errorMessage: null,
        });
      }
      if (url.includes('/api/v1/simulations/sim-1/results')) {
        return jsonResponse({
          items: [{ resultId: 'result-1', jobId: 'job-1', status: 'completed', createdAt: '2026-06-07T00:00:00Z' }],
        });
      }
      if (url.includes('/api/v1/results/result-1/fields')) {
        return jsonResponse({
          resultId: 'result-1',
          fields: ['phase'],
          items: [],
          totalFiles: null,
          totalSizeBytes: null,
          catalogStatus: 'live',
        });
      }
      if (url.includes('/api/v1/results/result-1/visualizations') && method === 'POST') {
        return jsonResponse({
          visualizationId: 'viz-1',
          resultId: 'result-1',
          status: 'created',
          viewerUrl: null,
          websocketUrl: null,
          createdAt: '2026-06-07T00:01:00Z',
        }, { status: 201 });
      }
      if (url.includes('/api/v1/visualizations/viz-1')) {
        return jsonResponse({
          visualizationId: 'viz-1',
          resultId: 'result-1',
          status: 'active',
          viewerUrl: null,
          websocketUrl: null,
          fieldsAvailable: ['phase'],
          currentTimestep: null,
          totalTimesteps: null,
        });
      }

      return jsonResponse({});
    });

    render(<PFMSimulationPage />);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /시뮬레이션 시작/ }));
    });
    await flushAsync();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    await flushAsync();

    expect(screen.getByRole('button', { name: /시각화 열기/ })).not.toBeDisabled();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /시각화 열기/ }));
    });
    await flushAsync();

    expect(screen.getByText('뷰어 URL이 아직 없습니다.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /스크린샷 다운로드/ })).toBeInTheDocument();
  });
});
