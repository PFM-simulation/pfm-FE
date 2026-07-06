import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  canAccessNodeMonitoring,
  getNodeCount,
  getNodeCpuUsage,
} from './nodeMonitoring';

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

describe('node monitoring API helpers', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.restoreAllMocks();
    global.fetch = vi.fn();
  });

  it('calls node monitoring endpoints', async () => {
    fetchMock()
      .mockResolvedValueOnce(jsonResponse({
        totalNodes: 27,
        checkedAt: '2026-07-06T00:00:00Z',
      }))
      .mockResolvedValueOnce(jsonResponse({
        totalNodes: 1,
        checkedAt: '2026-07-06T00:00:00Z',
        reservedCpusPerNode: 2,
        nodes: [],
      }));

    await getNodeCount();
    await getNodeCpuUsage();

    expect(fetchMock().mock.calls[0][0]).toBe(apiUrl('/api/v1/admin/nodes/count'));
    expect(fetchMock().mock.calls[1][0]).toBe(apiUrl('/api/v1/admin/nodes/cpu-usage'));
  });

  it('allows only admin and kmu_cmsl roles to see node monitoring', () => {
    expect(canAccessNodeMonitoring('admin')).toBe(true);
    expect(canAccessNodeMonitoring('kmu_cmsl')).toBe(true);
    expect(canAccessNodeMonitoring('user')).toBe(false);
    expect(canAccessNodeMonitoring(null)).toBe(false);
  });
});
