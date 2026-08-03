import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiRequest } from '../apiClient';
import {
  cancelVisualizationExport,
  controlVisualizationTime,
  createVisualization,
  createVisualizationAnimation,
  createVisualizationComposite,
  createVisualizationExport,
  createVisualizationWebSocketUrl,
  deleteVisualization,
  deleteVisualizationKeepalive,
  downloadVisualizationExportFile,
  downloadVisualizationScreenshot,
  getVisualization,
  getVisualizationExport,
  getVisualizationExportManifest,
  getVisualizationLatestFrame,
  getVisualizationTime,
  getVisualizationViewState,
  isVisualizationControllable,
  refreshVisualization,
  setVisualizationColormap,
  setVisualizationField,
  setVisualizationTimestep,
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

  it('sends Trame session control requests on their dedicated paths', async () => {
    vi.mocked(apiRequest).mockResolvedValue({});

    await refreshVisualization('viz 1');
    expect(apiRequest).toHaveBeenLastCalledWith('/api/v1/visualizations/viz%201/refresh', { method: 'POST' });

    await getVisualizationLatestFrame('viz 1');
    expect(apiRequest).toHaveBeenLastCalledWith('/api/v1/visualizations/viz%201/latest');

    await getVisualizationViewState('viz 1');
    expect(apiRequest).toHaveBeenLastCalledWith('/api/v1/visualizations/viz%201/view-state');

    await getVisualizationTime('viz 1');
    expect(apiRequest).toHaveBeenLastCalledWith('/api/v1/visualizations/viz%201/time');

    await createVisualizationAnimation('viz 1');
    expect(apiRequest).toHaveBeenLastCalledWith('/api/v1/visualizations/viz%201/animation', { method: 'POST' });
  });

  it('omits single-value control bodies instead of sending explicit null', async () => {
    vi.mocked(apiRequest).mockResolvedValue({});

    await setVisualizationField('viz 1');
    expect(apiRequest).toHaveBeenLastCalledWith('/api/v1/visualizations/viz%201/field', {
      method: 'POST',
      body: '{}',
    });

    await setVisualizationTimestep('viz 1', 4);
    expect(apiRequest).toHaveBeenLastCalledWith('/api/v1/visualizations/viz%201/timestep', {
      method: 'POST',
      body: '{"timestep":4}',
    });

    await setVisualizationColormap('viz 1', 'viridis');
    expect(apiRequest).toHaveBeenLastCalledWith('/api/v1/visualizations/viz%201/colormap', {
      method: 'POST',
      body: '{"colormap":"viridis"}',
    });
  });

  it("rejects a set time control without a timestep", async () => {
    await expect(controlVisualizationTime('viz 1', { action: 'set' })).rejects.toThrow(/timestep/);
    expect(apiRequest).not.toHaveBeenCalled();
  });

  it('creates an export job and reads its status, manifest, and cancel on export paths', async () => {
    vi.mocked(apiRequest).mockResolvedValue({});

    await createVisualizationExport('viz 1', { type: 'animation', frameRate: 12 });
    expect(apiRequest).toHaveBeenLastCalledWith('/api/v1/visualizations/viz%201/exports', {
      method: 'POST',
      body: '{"type":"animation","frameRate":12}',
    });

    await getVisualizationExport('viz 1', 'job 1');
    expect(apiRequest).toHaveBeenLastCalledWith('/api/v1/visualizations/viz%201/exports/job%201');

    await getVisualizationExportManifest('viz 1', 'job 1');
    expect(apiRequest).toHaveBeenLastCalledWith('/api/v1/visualizations/viz%201/exports/job%201/manifest');

    await cancelVisualizationExport('viz 1', 'job 1');
    expect(apiRequest).toHaveBeenLastCalledWith(
      '/api/v1/visualizations/viz%201/exports/job%201/cancel',
      { method: 'POST' },
    );
  });

  it('encodes each export artifact path segment while preserving separators', async () => {
    vi.mocked(downloadBinary).mockResolvedValue({
      blob: new Blob(['ok']),
      filename: 'frame 1.png',
      contentType: 'image/png',
    });

    await downloadVisualizationExportFile('viz 1', 'job 1', 'frames/frame 1.png');

    expect(downloadBinary).toHaveBeenLastCalledWith(
      '/api/v1/visualizations/viz%201/exports/job%201/files/frames/frame%201.png',
      'frame 1.png',
    );
  });

  it('posts a composite request body for the binary download', async () => {
    vi.mocked(downloadBinary).mockResolvedValue({
      blob: new Blob(['ok']),
      filename: 'composite.png',
      contentType: 'image/png',
    });

    await createVisualizationComposite('viz 1', {
      panels: [{ field: 'TEMP', timestep: 2 }],
      columns: 2,
    });

    expect(downloadBinary).toHaveBeenLastCalledWith(
      '/api/v1/visualizations/viz%201/composite',
      'visualization-viz 1-composite.png',
      {
        method: 'POST',
        body: '{"panels":[{"field":"TEMP","timestep":2}],"columns":2}',
      },
    );
  });
});
