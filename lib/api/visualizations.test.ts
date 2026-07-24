import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiRequest } from '../apiClient';
import {
  createVisualization,
  createVisualizationWebSocketUrl,
  deleteVisualization,
  deleteVisualizationKeepalive,
  downloadVisualizationScreenshot,
  getVisualization,
  isVisualizationControllable,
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
      field: 'phase',
      colormap: 'coolwarm',
      viewAngle: 'xz',
    });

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

  it('rejects explicit null control values instead of silently treating them as omitted', async () => {
    await expect(updateVisualization('viz/1', {
      field: null,
    } as never)).rejects.toThrow('does not accept explicit null values');

    expect(apiRequest).not.toHaveBeenCalled();
  });

  it('allows controls only while a visualization is created or active', () => {
    expect(isVisualizationControllable('created')).toBe(true);
    expect(isVisualizationControllable('active')).toBe(true);
    expect(isVisualizationControllable('closing')).toBe(false);
    expect(isVisualizationControllable('closed')).toBe(false);
    expect(isVisualizationControllable('failed')).toBe(false);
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
  });
});
