import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiRequest } from '../apiClient';
import {
  getDohyenDerivedOutputContent,
  getDohyenDerivedOutputState,
  requestDohyenDerivedOutput,
} from './resultDerivedOutputs';

vi.mock('../apiClient', () => ({
  apiRequest: vi.fn(),
}));

describe('result derived output API', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('requests ElectricPotential analysis with the actual output timestep', async () => {
    vi.mocked(apiRequest).mockResolvedValue({ status: 'queued' });

    await requestDohyenDerivedOutput('result/1', 10000);

    expect(apiRequest).toHaveBeenCalledWith(
      '/api/v1/results/result%2F1/derived-outputs/dohyen',
      {
        method: 'POST',
        body: JSON.stringify({ outputTimestep: 10000 }),
      },
    );
  });

  it('gets lifecycle state and VTK content through the Dohyen endpoints', async () => {
    vi.mocked(apiRequest).mockResolvedValue({ status: 'completed' });

    await getDohyenDerivedOutputState('result 1', 20000);
    await getDohyenDerivedOutputContent('result 1', 20000, { includePieces: true });

    expect(apiRequest).toHaveBeenNthCalledWith(
      1,
      '/api/v1/results/result%201/derived-outputs/dohyen/20000',
    );
    expect(apiRequest).toHaveBeenNthCalledWith(
      2,
      '/api/v1/results/result%201/derived-outputs/dohyen/20000/content?includePieces=true',
      { priority: undefined, signal: undefined },
    );
  });
});
