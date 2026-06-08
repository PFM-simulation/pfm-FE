import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiRequest } from '../apiClient';
import {
  downloadResultFile,
  getResult,
  listResultFieldFiles,
  listResultFields,
  listSimulationResults,
} from './results';
import { downloadBinary } from './http';

vi.mock('../apiClient', () => ({
  ApiError: class ApiError extends Error {},
  apiRequest: vi.fn(),
  authFetch: vi.fn(),
  getRequiredPfmApiBaseUrl: vi.fn(() => 'http://pfm.test'),
}));

vi.mock('./http', async () => {
  const actual = await vi.importActual<typeof import('./http')>('./http');
  return {
    ...actual,
    downloadBinary: vi.fn(),
  };
});

describe('results API', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('lists and gets results with encoded ids', async () => {
    vi.mocked(apiRequest).mockResolvedValue({ items: [] });

    await listSimulationResults('sim/1');
    await getResult('result 1');
    await listResultFields('result 1');

    expect(apiRequest).toHaveBeenNthCalledWith(1, '/api/v1/simulations/sim%2F1/results');
    expect(apiRequest).toHaveBeenNthCalledWith(2, '/api/v1/results/result%201');
    expect(apiRequest).toHaveBeenNthCalledWith(3, '/api/v1/results/result%201/fields');
  });

  it('lists result field files with encoded field and query params', async () => {
    vi.mocked(apiRequest).mockResolvedValue({ items: [] });

    await listResultFieldFiles('result 1', 'phase/x', {
      page: 2,
      size: 50,
      timestep: 150,
      fromTimestep: 100,
      toTimestep: 200,
      refresh: false,
    });

    expect(apiRequest).toHaveBeenCalledWith(
      '/api/v1/results/result%201/fields/phase%2Fx/files?page=2&size=50&timestep=150&refresh=false',
    );
  });

  it('downloads result files through binary helper', async () => {
    vi.mocked(downloadBinary).mockResolvedValue({
      blob: new Blob(['ok']),
      filename: 'phase.vti',
      contentType: 'application/octet-stream',
    });

    await downloadResultFile('result 1', 'file/1', 'fallback.vti');

    expect(downloadBinary).toHaveBeenCalledWith(
      '/api/v1/results/result%201/files/file%2F1/download',
      'fallback.vti',
    );
  });
});
