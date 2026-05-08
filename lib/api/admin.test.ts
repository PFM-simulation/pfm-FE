import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildAdminQueryKeys,
  downloadResultFile,
  getFilenameFromContentDisposition,
  getJob,
  listAdminSimulations,
  listJobEvents,
  listSimulationJobs,
} from './admin';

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
      '/api/v1/admin/simulations?status=running&userId=user-1&page=2&size=50',
    );
  });

  it('always includes sync on job list, detail, and events requests', async () => {
    fetchMock()
      .mockResolvedValueOnce(jsonResponse({ items: [] }))
      .mockResolvedValueOnce(jsonResponse({ jobId: 'job-1', status: 'running' }))
      .mockResolvedValueOnce(jsonResponse({ items: [] }));

    await listSimulationJobs('sim 1', { sync: false });
    await getJob('job/1', { sync: true });
    await listJobEvents('job-1', { sync: false });

    expect(fetchMock().mock.calls[0][0]).toBe('/api/v1/simulations/sim%201/jobs?sync=false');
    expect(fetchMock().mock.calls[1][0]).toBe('/api/v1/jobs/job%2F1?sync=true');
    expect(fetchMock().mock.calls[2][0]).toBe('/api/v1/jobs/job-1/events?sync=false');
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
      '/api/v1/results/result-1/files/file%2F1/download',
    );
    expect(result.filename).toBe('log.txt');
    expect(result.contentType).toBe('text/plain; charset=utf-8');
    expect(result.blob).toBeInstanceOf(Blob);
    expect(result.blob.size).toBeGreaterThan(0);
  });
});
