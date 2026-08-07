import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getDohyenDerivedOutputContent,
  getDohyenDerivedOutputState,
  requestDohyenDerivedOutput,
} from '@/lib/api/resultDerivedOutputs';
import {
  ELECTRIC_POTENTIAL_FIELD,
  ELECTRIC_POTENTIAL_WIRE_FIELD,
  isElectricPotentialField,
  loadElectricPotentialContent,
} from './electricPotentialSource';

vi.mock('@/lib/api/resultDerivedOutputs', () => ({
  getDohyenDerivedOutputContent: vi.fn(),
  getDohyenDerivedOutputState: vi.fn(),
  requestDohyenDerivedOutput: vi.fn(),
}));

const completedState = {
  outputTimestep: 10000,
  physicalTime: null,
  status: 'completed' as const,
  createdAt: '2026-08-07T00:00:00Z',
  updatedAt: '2026-08-07T00:00:01Z',
  startedAt: null,
  completedAt: null,
  errorCode: null,
  errorMessage: null,
};

const content = {
  field: ELECTRIC_POTENTIAL_WIRE_FIELD,
  timestep: 10000,
  physical_time: null,
  filename: 'ElectricPotential_V_00010000.pvtr',
  content: '<VTKFile />',
  content_encoding: 'utf-8',
  media_type: 'application/xml',
  size_bytes: 11,
  piece_files: [],
  total_piece_files: 0,
};

describe('ElectricPotential VTK source', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getDohyenDerivedOutputContent).mockResolvedValue(content);
  });

  it('recognizes only the public viewer field name', () => {
    expect(isElectricPotentialField(ELECTRIC_POTENTIAL_FIELD)).toBe(true);
    expect(isElectricPotentialField(ELECTRIC_POTENTIAL_WIRE_FIELD)).toBe(false);
    expect(isElectricPotentialField('phase')).toBe(false);
  });

  it('reuses a completed analysis without creating another one', async () => {
    vi.mocked(getDohyenDerivedOutputState).mockResolvedValue(completedState);

    await expect(loadElectricPotentialContent('result-1', 10000)).resolves.toBe(content);

    expect(requestDohyenDerivedOutput).not.toHaveBeenCalled();
    expect(getDohyenDerivedOutputContent).toHaveBeenCalledWith(
      'result-1',
      10000,
      expect.objectContaining({ includePieces: true }),
    );
  });

  it('creates a missing analysis once and then loads its content', async () => {
    vi.mocked(getDohyenDerivedOutputState).mockRejectedValueOnce({
      code: 'NOT_FOUND',
      status: 404,
      message: 'missing',
    });
    vi.mocked(requestDohyenDerivedOutput).mockResolvedValue(completedState);

    await expect(loadElectricPotentialContent('result-1', 10000)).resolves.toBe(content);

    expect(requestDohyenDerivedOutput).toHaveBeenCalledTimes(1);
    expect(requestDohyenDerivedOutput).toHaveBeenCalledWith('result-1', 10000);
  });

  it('starts one new analysis when the previous lifecycle is definitively failed', async () => {
    vi.mocked(getDohyenDerivedOutputState).mockResolvedValue({
      ...completedState,
      status: 'failed',
      errorCode: 'SOLVER_FAILED',
      errorMessage: 'failed',
    });
    vi.mocked(requestDohyenDerivedOutput).mockResolvedValue(completedState);

    await expect(loadElectricPotentialContent('result-1', 10000)).resolves.toBe(content);

    expect(requestDohyenDerivedOutput).toHaveBeenCalledTimes(1);
  });

  it('does not repeat an ambiguous create request', async () => {
    vi.mocked(getDohyenDerivedOutputState)
      .mockRejectedValueOnce({ code: 'NOT_FOUND', status: 404, message: 'missing' })
      .mockResolvedValueOnce(completedState);
    vi.mocked(requestDohyenDerivedOutput).mockRejectedValue({
      code: 'UPSTREAM_LAB_ERROR',
      status: 502,
      message: 'uncertain',
    });

    await expect(loadElectricPotentialContent('result-1', 10000)).resolves.toBe(content);

    expect(requestDohyenDerivedOutput).toHaveBeenCalledTimes(1);
    expect(getDohyenDerivedOutputState).toHaveBeenCalledTimes(2);
  });
});
