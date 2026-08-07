import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiRequest } from '../apiClient';
import {
  downloadResultFile,
  getResultFieldTimestepContent,
  getResult,
  listResultFieldFiles,
  listResultFieldTimestepLabels,
  listResultFields,
  listResultFieldTimesteps,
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

  it('lists result field timesteps through the API server proxy', async () => {
    vi.mocked(apiRequest).mockResolvedValue({
      total_timesteps: 3,
    });

    await listResultFieldTimesteps('result 1', 'phase/x');

    expect(apiRequest).toHaveBeenCalledWith(
      '/api/v1/results/result%201/fields/phase%2Fx/timesteps',
    );
  });

  it('collects actual output timestep labels from the paginated field files contract', async () => {
    vi.mocked(apiRequest)
      .mockResolvedValueOnce({
        items: [
          { timestep: 10000 },
          { timestep: 20000 },
        ],
        page: 1,
        size: 100,
        total: 3,
        hasNext: true,
      })
      .mockResolvedValueOnce({
        items: [
          { timestep: 40000 },
        ],
        page: 2,
        size: 100,
        total: 3,
        hasNext: false,
      });

    await expect(
      listResultFieldTimestepLabels('result 1', 'phase/x', 3),
    ).resolves.toEqual([10000, 20000, 40000]);

    expect(apiRequest).toHaveBeenNthCalledWith(
      1,
      '/api/v1/results/result%201/fields/phase%2Fx/files?page=1&size=100&refresh=false',
    );
    expect(apiRequest).toHaveBeenNthCalledWith(
      2,
      '/api/v1/results/result%201/fields/phase%2Fx/files?page=2&size=100&refresh=false',
    );
  });

  it('continues a growing timestep catalog from its incomplete tail page', async () => {
    const existingLabels = Array.from({ length: 150 }, (_, index) => index);
    vi.mocked(apiRequest).mockResolvedValueOnce({
      items: Array.from({ length: 51 }, (_, index) => ({ timestep: 149 + index })),
      page: 2,
      size: 100,
      total: 200,
      hasNext: false,
    });

    await expect(listResultFieldTimestepLabels(
      'result 1',
      'phase/x',
      200,
      { existingLabels },
    )).resolves.toEqual(Array.from({ length: 200 }, (_, index) => index));

    expect(apiRequest).toHaveBeenCalledTimes(1);
    expect(apiRequest).toHaveBeenCalledWith(
      '/api/v1/results/result%201/fields/phase%2Fx/files?page=2&size=100&refresh=false',
    );
  });

  it('publishes partial labels after each completed files page', async () => {
    const onPage = vi.fn();
    vi.mocked(apiRequest)
      .mockResolvedValueOnce({
        items: [{ timestep: 10 }, { timestep: 20 }],
        page: 1,
        size: 100,
        total: 3,
        hasNext: true,
      })
      .mockResolvedValueOnce({
        items: [{ timestep: 30 }],
        page: 2,
        size: 100,
        total: 3,
        hasNext: false,
      });

    await listResultFieldTimestepLabels('result-1', 'phase', 3, { onPage });

    expect(onPage).toHaveBeenNthCalledWith(1, [10, 20]);
    expect(onPage).toHaveBeenNthCalledWith(2, [10, 20, 30]);
  });

  it('gets VTK timestep XML content with piece files through the API server proxy', async () => {
    vi.mocked(apiRequest).mockResolvedValue({
      user_uuid: 'private-user',
      simulation_id: 'private-lab-simulation',
      field: 'phase/x',
      timestep: 7,
      filename: 'phase_7.pvtr',
      content: '<VTKFile />',
      content_encoding: 'utf-8',
      media_type: 'application/xml',
      size_bytes: 11,
      piece_files: [],
      total_piece_files: 0,
      physical_time: null,
    });

    const response = await getResultFieldTimestepContent('result 1', 'phase/x', 7, {
      includePieces: true,
    });

    expect(apiRequest).toHaveBeenCalledWith(
      '/api/v1/results/result%201/fields/phase%2Fx/timesteps/7/content?includePieces=true',
      {
        signal: undefined,
      },
    );
    expect(response).toEqual({
      field: 'phase/x',
      timestep: 7,
      filename: 'phase_7.pvtr',
      content: '<VTKFile />',
      content_encoding: 'utf-8',
      media_type: 'application/xml',
      size_bytes: 11,
      piece_files: [],
      total_piece_files: 0,
      physical_time: null,
    });
    expect(response).not.toHaveProperty('user_uuid');
    expect(response).not.toHaveProperty('simulation_id');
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
