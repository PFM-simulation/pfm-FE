import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildAdminQueryKeys,
  cancelJob,
  closeVisualization,
  createVisualization,
  downloadResultFile,
  getJob,
  getSimulation,
  getSimulationInputPreview,
  getVisualization,
  getVisualizationScreenshot,
  listAdminAccountRequests,
  listAdminSimulations,
  listJobEvents,
  listResultFieldFiles,
  listResultFields,
  listSimulationJobs,
  reviewAccountRequest,
  updateVisualization,
} from './admin';
import { getFilenameFromContentDisposition } from './http';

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

function apiUrl(path: string): string {
  return `https://pfm.example.com${path}`;
}

describe('PFM admin API helpers', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.restoreAllMocks();
    global.fetch = vi.fn();
  });

  it('builds admin simulation list query params', async () => {
    fetchMock().mockResolvedValueOnce(jsonResponse({ items: [] }));

    await listAdminSimulations({
      status: 'running',
      userId: 'user-1',
      page: 2,
      size: 50,
    });

    expect(fetchMock().mock.calls[0][0]).toBe(
      apiUrl('/api/v1/admin/simulations?status=running&userId=user-1&page=2&size=50'),
    );
  });

  it('omits empty optional admin simulation filters', async () => {
    fetchMock().mockResolvedValueOnce(jsonResponse({ items: [] }));

    await listAdminSimulations({
      userId: '',
      page: 1,
      size: 20,
    });

    expect(fetchMock().mock.calls[0][0]).toBe(apiUrl('/api/v1/admin/simulations?page=1&size=20'));
  });

  it('builds account request queries and review paths', async () => {
    fetchMock()
      .mockResolvedValueOnce(jsonResponse({ items: [], page: 2, size: 10, total: 0 }))
      .mockResolvedValueOnce(jsonResponse({ requestId: 'request/1', status: 'approved' }));

    await listAdminAccountRequests({
      status: 'pending',
      page: 2,
      size: 10,
    });
    await reviewAccountRequest('request/1', {
      action: 'approve',
      role: 'admin',
    });

    expect(fetchMock().mock.calls[0][0]).toBe(
      apiUrl('/api/v1/admin/account-requests?status=pending&page=2&size=10'),
    );
    expect(fetchMock().mock.calls[1][0]).toBe(
      apiUrl('/api/v1/admin/account-requests/request%2F1'),
    );
    expect(fetchMock().mock.calls[1][1]?.method).toBe('PATCH');
    expect(JSON.parse(fetchMock().mock.calls[1][1]?.body as string)).toEqual({
      action: 'approve',
      role: 'admin',
    });
  });

  it('encodes simulation detail and input preview paths', async () => {
    fetchMock()
      .mockResolvedValueOnce(jsonResponse({ simulationId: 'sim/1' }))
      .mockResolvedValueOnce(jsonResponse({ simulationId: 'sim/1', content: '' }));

    await getSimulation('sim/1');
    await getSimulationInputPreview('sim/1');

    expect(fetchMock().mock.calls[0][0]).toBe(apiUrl('/api/v1/simulations/sim%2F1'));
    expect(fetchMock().mock.calls[1][0]).toBe(apiUrl('/api/v1/simulations/sim%2F1/input-preview'));
  });

  it('always includes sync on job list, detail, and events requests', async () => {
    fetchMock()
      .mockResolvedValueOnce(jsonResponse({ items: [] }))
      .mockResolvedValueOnce(jsonResponse({ jobId: 'job-1', status: 'running' }))
      .mockResolvedValueOnce(jsonResponse({ items: [] }));

    await listSimulationJobs('sim 1', { sync: false });
    await getJob('job/1', { sync: true });
    await listJobEvents('job-1', { sync: false });

    expect(fetchMock().mock.calls[0][0]).toBe(apiUrl('/api/v1/simulations/sim%201/jobs?sync=false'));
    expect(fetchMock().mock.calls[1][0]).toBe(apiUrl('/api/v1/jobs/job%2F1?sync=true'));
    expect(fetchMock().mock.calls[2][0]).toBe(apiUrl('/api/v1/jobs/job-1/events?sync=false'));
  });

  it('encodes cancel job paths', async () => {
    const response = {
      jobId: 'job/1',
      status: 'stop_pending',
      cancelledAt: null,
    };
    fetchMock().mockResolvedValueOnce(jsonResponse(response));

    await expect(cancelJob('job/1')).resolves.toEqual(response);

    expect(fetchMock().mock.calls[0][0]).toBe(apiUrl('/api/v1/jobs/job%2F1/cancel'));
    expect(fetchMock().mock.calls[0][1]?.method).toBe('POST');
  });

  it('encodes result fields and field file paths with filters', async () => {
    fetchMock()
      .mockResolvedValueOnce(jsonResponse({ resultId: 'result/1', fields: [], items: [] }))
      .mockResolvedValueOnce(jsonResponse({ resultId: 'result/1', fieldName: 'FE/NI', items: [] }));

    await listResultFields('result/1');
    await listResultFieldFiles('result/1', 'FE/NI', {
      page: 2,
      size: 25,
      timestep: 150,
      fromTimestep: 100,
      toTimestep: 200,
      refresh: false,
    });

    expect(fetchMock().mock.calls[0][0]).toBe(apiUrl('/api/v1/results/result%2F1/fields'));
    expect(fetchMock().mock.calls[1][0]).toBe(
      apiUrl('/api/v1/results/result%2F1/fields/FE%2FNI/files?page=2&size=25&timestep=150&refresh=false'),
    );
  });

  it('calls visualization helpers with encoded paths and JSON bodies', async () => {
    fetchMock()
      .mockResolvedValueOnce(jsonResponse({ visualizationId: 'viz-1' }))
      .mockResolvedValueOnce(jsonResponse({ visualizationId: 'viz/1' }))
      .mockResolvedValueOnce(jsonResponse({ visualizationId: 'viz/1', updated: {} }))
      .mockResolvedValueOnce(jsonResponse({ visualizationId: 'viz/1', status: 'closed' }));

    await createVisualization('result/1', {
      field: 'TEMP',
      colormap: 'viridis',
      viewAngle: 'xz',
    });
    await getVisualization('viz/1');
    await updateVisualization('viz/1', { timestep: 120, zoom: 1.2, reset: true });
    await closeVisualization('viz/1');

    expect(fetchMock().mock.calls[0][0]).toBe(apiUrl('/api/v1/results/result%2F1/visualizations'));
    expect(fetchMock().mock.calls[0][1]?.method).toBe('POST');
    expect(JSON.parse(fetchMock().mock.calls[0][1]?.body as string)).toEqual({
      field: 'TEMP',
      colormap: 'viridis',
      viewAngle: 'xz',
    });
    expect(fetchMock().mock.calls[1][0]).toBe(apiUrl('/api/v1/visualizations/viz%2F1'));
    expect(fetchMock().mock.calls[2][0]).toBe(apiUrl('/api/v1/visualizations/viz%2F1'));
    expect(fetchMock().mock.calls[2][1]?.method).toBe('PATCH');
    expect(JSON.parse(fetchMock().mock.calls[2][1]?.body as string)).toEqual({
      timestep: 120,
      zoom: 1.2,
      reset: true,
    });
    expect(fetchMock().mock.calls[3][0]).toBe(apiUrl('/api/v1/visualizations/viz%2F1'));
    expect(fetchMock().mock.calls[3][1]?.method).toBe('DELETE');
  });

  it('returns stable query keys with sync included', () => {
    expect(buildAdminQueryKeys.jobs('sim-1', { sync: false })).toEqual([
      'pfmAdmin',
      'jobs',
      'list',
      'sim-1',
      { sync: false },
    ]);
    expect(buildAdminQueryKeys.jobEvents('job-1', { sync: true })).toEqual([
      'pfmAdmin',
      'jobs',
      'events',
      'job-1',
      { sync: true },
    ]);
    expect(buildAdminQueryKeys.resultFields('result-1')).toEqual([
      'pfmAdmin',
      'results',
      'fields',
      'result-1',
    ]);
    expect(buildAdminQueryKeys.resultFieldFiles('result-1', 'TEMP', {
      page: 2,
      size: 25,
      fromTimestep: 10,
      toTimestep: 20,
    })).toEqual([
      'pfmAdmin',
      'results',
      'fieldFiles',
      'result-1',
      'TEMP',
      {
        page: 2,
        size: 25,
        fromTimestep: 10,
        toTimestep: 20,
      },
    ]);
    expect(buildAdminQueryKeys.visualizationDetail('viz-1')).toEqual([
      'pfmAdmin',
      'visualizations',
      'detail',
      'viz-1',
    ]);
  });

  it('extracts filenames from content disposition headers', () => {
    expect(getFilenameFromContentDisposition('attachment; filename="AA_PFM_input.TXT"')).toBe(
      'AA_PFM_input.TXT',
    );
    expect(getFilenameFromContentDisposition("attachment; filename*=UTF-8''result%20file.vtk")).toBe(
      'result file.vtk',
    );
  });

  it('downloads result files as blobs with filename and content type', async () => {
    fetchMock().mockResolvedValueOnce(
      new Response(new Blob(['hello'], { type: 'text/plain' }), {
        status: 200,
        headers: {
          'Content-Disposition': 'attachment; filename="log.txt"',
          'Content-Type': 'text/plain; charset=utf-8',
        },
      }),
    );

    const result = await downloadResultFile('result-1', 'file/1');

    expect(fetchMock().mock.calls[0][0]).toBe(
      apiUrl('/api/v1/results/result-1/files/file%2F1/download'),
    );
    expect(result.filename).toBe('log.txt');
    expect(result.contentType).toBe('text/plain; charset=utf-8');
    expect(result.blob.size).toBeGreaterThan(0);
    expect(result.blob.type).toBe('text/plain;charset=utf-8');
  });

  it('uses download fallback filenames when attachment headers omit filenames', async () => {
    fetchMock().mockResolvedValueOnce(
      new Response(new Blob(['hello'], { type: 'application/octet-stream' }), {
        status: 200,
        headers: {
          'Content-Type': 'application/octet-stream',
        },
      }),
    );

    const result = await downloadResultFile('result-1', 'file-1', 'fallback.dat');

    expect(result.filename).toBe('fallback.dat');
    expect(result.contentType).toBe('application/octet-stream');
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
      apiUrl('/api/v1/visualizations/viz%2F1/screenshot?format=png&width=640&height=480'),
    );
    expect(result.filename).toBe('screenshot.png');
    expect(result.contentType).toBe('image/png');
    expect(result.blob.size).toBeGreaterThan(0);
    expect(result.blob.type).toBe('image/png');
  });
});
