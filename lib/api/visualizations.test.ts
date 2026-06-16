import { beforeEach, describe, expect, it, vi } from 'vitest';

<<<<<<< HEAD
import {
  buildVisualizationWebSocketUrl,
  closeVisualization,
  createVisualization,
  getVisualization,
  getVisualizationScreenshot,
  listResultFields,
  updateVisualization,
} from './visualizations';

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

describe('PFM visualization API helpers', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.restoreAllMocks();
    global.fetch = vi.fn();
  });

  it('calls visualization helpers with encoded paths and camelCase JSON bodies', async () => {
    fetchMock()
      .mockResolvedValueOnce(jsonResponse({ resultId: 'result/1', fields: ['phase'], items: [] }))
      .mockResolvedValueOnce(jsonResponse({ visualizationId: 'viz-1' }))
      .mockResolvedValueOnce(jsonResponse({ visualizationId: 'viz/1' }))
      .mockResolvedValueOnce(jsonResponse({ visualizationId: 'viz/1', updated: {} }))
      .mockResolvedValueOnce(jsonResponse({ visualizationId: 'viz/1', status: 'closed' }));

    await listResultFields('result/1');
    await createVisualization('result/1', {
=======
import { apiRequest } from '../apiClient';
import {
  createVisualization,
  createVisualizationWebSocketUrl,
  deleteVisualization,
  deleteVisualizationKeepalive,
  downloadVisualizationScreenshot,
  getVisualization,
  updateVisualization,
} from './visualizations';
import { downloadBinary, sendKeepaliveRequest } from './http';

vi.mock('../apiClient', () => ({
  ApiError: class ApiError extends Error {},
  apiRequest: vi.fn(),
  authFetch: vi.fn(),
  getRequiredPfmApiBaseUrl: vi.fn(() => 'https://pfm.test'),
}));

vi.mock('./http', async () => {
  const actual = await vi.importActual<typeof import('./http')>('./http');
  return {
    ...actual,
    downloadBinary: vi.fn(),
    sendKeepaliveRequest: vi.fn(),
  };
});

describe('visualizations API', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('creates a visualization for a result', async () => {
    vi.mocked(apiRequest).mockResolvedValue({ visualizationId: 'viz 1' });

    await createVisualization('result 1', {
>>>>>>> 0f4de6f9ae148bff1237c719b26ce58e348b6e4f
      field: 'phase',
      colormap: 'coolwarm',
      viewAngle: 'xz',
    });
<<<<<<< HEAD
    await getVisualization('viz/1');
    await updateVisualization('viz/1', { timestep: 120 });
    await closeVisualization('viz/1');

    expect(fetchMock().mock.calls[0][0]).toBe('/api/v1/results/result%2F1/fields');
    expect(fetchMock().mock.calls[1][0]).toBe('/api/v1/results/result%2F1/visualizations');
    expect(fetchMock().mock.calls[1][1]?.method).toBe('POST');
    expect(JSON.parse(fetchMock().mock.calls[1][1]?.body as string)).toEqual({
      field: 'phase',
      colormap: 'coolwarm',
      viewAngle: 'xz',
    });
    expect(fetchMock().mock.calls[2][0]).toBe('/api/v1/visualizations/viz%2F1');
    expect(fetchMock().mock.calls[3][0]).toBe('/api/v1/visualizations/viz%2F1');
    expect(fetchMock().mock.calls[3][1]?.method).toBe('PATCH');
    expect(JSON.parse(fetchMock().mock.calls[3][1]?.body as string)).toEqual({
      timestep: 120,
    });
    expect(fetchMock().mock.calls[4][0]).toBe('/api/v1/visualizations/viz%2F1');
    expect(fetchMock().mock.calls[4][1]?.method).toBe('DELETE');
  });

  it('downloads visualization screenshots as png blobs', async () => {
    fetchMock().mockResolvedValueOnce(
      new Response(new Blob(['png'], { type: 'image/png' }), {
        status: 200,
        headers: {
          'Content-Disposition': 'attachment; filename="screenshot.png"',
          'Content-Type': 'image/png',
        },
      }),
    );

    const result = await getVisualizationScreenshot('viz/1', {
      width: 640,
      height: 480,
    });

    expect(fetchMock().mock.calls[0][0]).toBe(
      '/api/v1/visualizations/viz%2F1/screenshot?format=png&width=640&height=480',
    );
    expect(result.filename).toBe('screenshot.png');
    expect(result.contentType).toBe('image/png');
    expect(result.blob.size).toBeGreaterThan(0);
    expect(result.blob.type).toBe('image/png');
  });

  it('builds visualization websocket URLs with encoded path segments and accessToken query', () => {
    const url = buildVisualizationWebSocketUrl('viz/1', 'token/value');
    const parsed = new URL(url);

    expect(parsed.protocol).toBe('ws:');
    expect(parsed.pathname).toBe('/api/v1/visualizations/viz%2F1/ws');
    expect(parsed.searchParams.get('accessToken')).toBe('token/value');
=======

    expect(apiRequest).toHaveBeenCalledWith('/api/v1/results/result%201/visualizations', {
      method: 'POST',
      body: JSON.stringify({
        field: 'phase',
        colormap: 'coolwarm',
        viewAngle: 'xz',
      }),
    });
  });

  it('gets, updates, and deletes visualization detail with encoded id', async () => {
    vi.mocked(apiRequest).mockResolvedValue({ visualizationId: 'viz 1' });

    await getVisualization('viz/1');
    await updateVisualization('viz/1', {
      field: '',
      colormap: undefined,
      timestep: 10,
      zoom: 1.2,
    });
    await deleteVisualization('viz/1');

    expect(apiRequest).toHaveBeenNthCalledWith(1, '/api/v1/visualizations/viz%2F1');
    expect(apiRequest).toHaveBeenNthCalledWith(2, '/api/v1/visualizations/viz%2F1', {
      method: 'PATCH',
      body: JSON.stringify({ timestep: 10, zoom: 1.2 }),
    });
    expect(apiRequest).toHaveBeenNthCalledWith(3, '/api/v1/visualizations/viz%2F1', {
      method: 'DELETE',
    });
  });

  it('rejects empty visualization updates before calling the API', async () => {
    await expect(updateVisualization('viz/1', {
      field: '',
      colormap: undefined,
    })).rejects.toThrow('updateVisualization requires at least one field.');

    expect(apiRequest).not.toHaveBeenCalled();
  });

  it('sends keepalive delete without exposing raw fetch to UI', () => {
    deleteVisualizationKeepalive('viz/1');

    expect(sendKeepaliveRequest).toHaveBeenCalledWith('/api/v1/visualizations/viz%2F1', {
      method: 'DELETE',
    });
  });

  it('downloads screenshots through binary helper', async () => {
    vi.mocked(downloadBinary).mockResolvedValue({
      blob: new Blob(['ok']),
      filename: 'viz.png',
      contentType: 'image/png',
    });

    await downloadVisualizationScreenshot('viz 1', { width: 320, height: 180 });

    expect(downloadBinary).toHaveBeenCalledWith(
      '/api/v1/visualizations/viz%201/screenshot?format=png&width=320&height=180',
      'visualization-viz 1.png',
    );
  });

  it('builds visualization websocket url', () => {
    expect(createVisualizationWebSocketUrl('viz 1', {
      accessToken: 'token',
    })).toBe('wss://pfm.test/api/v1/visualizations/viz%201/ws?accessToken=token');
>>>>>>> 0f4de6f9ae148bff1237c719b26ce58e348b6e4f
  });
});
