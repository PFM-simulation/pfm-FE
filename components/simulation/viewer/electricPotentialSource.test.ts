import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getDohyenDerivedOutputContent,
  getDohyenDerivedOutputState,
  requestDohyenDerivedOutput,
} from '@/lib/api/resultDerivedOutputs';
import {
  ELECTRIC_POTENTIAL_POLL_MS,
  ELECTRIC_POTENTIAL_SOURCE_FIELD,
  ELECTRIC_POTENTIAL_WIRE_FIELD,
  getElectricPotentialMetadataField,
  loadElectricPotentialContent,
  runElectricPotentialAnalysis,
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
  completedAt: '2026-08-07T00:00:01Z',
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
    vi.useRealTimers();
    vi.clearAllMocks();
    vi.mocked(getDohyenDerivedOutputContent).mockResolvedValue(content);
  });

  it('uses only the exact iP1 field as Dohyen timestep metadata', () => {
    expect(ELECTRIC_POTENTIAL_SOURCE_FIELD).toBe('iP1');
    expect(getElectricPotentialMetadataField(['phase', 'iP1', 'TEMP'])).toBe('iP1');
    expect(getElectricPotentialMetadataField(['phase', 'ip1', 'TEMP'])).toBeNull();
    expect(getElectricPotentialMetadataField(['phase', 'TEMP'])).toBeNull();
  });

  it('starts every explicit conversion with the documented POST endpoint', async () => {
    vi.mocked(requestDohyenDerivedOutput).mockResolvedValue(completedState);

    await expect(runElectricPotentialAnalysis('result-1', 10000)).resolves.toBe(completedState);

    expect(requestDohyenDerivedOutput).toHaveBeenCalledWith('result-1', 10000, {});
    expect(getDohyenDerivedOutputState).not.toHaveBeenCalled();
  });

  it('does not repeat an ambiguous create request', async () => {
    vi.mocked(getDohyenDerivedOutputState).mockResolvedValueOnce(completedState);
    vi.mocked(requestDohyenDerivedOutput).mockRejectedValue({
      code: 'UPSTREAM_LAB_ERROR',
      status: 502,
      message: 'uncertain',
    });

    await expect(runElectricPotentialAnalysis('result-1', 10000)).resolves.toBe(completedState);

    expect(requestDohyenDerivedOutput).toHaveBeenCalledTimes(1);
    expect(getDohyenDerivedOutputState).toHaveBeenCalledTimes(1);
  });

  it('polls lifecycle state after POST returns queued', async () => {
    vi.useFakeTimers();
    vi.mocked(requestDohyenDerivedOutput).mockResolvedValue({
      ...completedState,
      status: 'queued',
      completedAt: null,
    });
    vi.mocked(getDohyenDerivedOutputState).mockResolvedValue(completedState);

    const request = runElectricPotentialAnalysis('result-1', 10000);
    await vi.advanceTimersByTimeAsync(ELECTRIC_POTENTIAL_POLL_MS);

    await expect(request).resolves.toBe(completedState);
    expect(getDohyenDerivedOutputState).toHaveBeenCalledWith('result-1', 10000, {});
    vi.useRealTimers();
  });

  it('keeps viewer content loading read-only', async () => {
    vi.mocked(getDohyenDerivedOutputState).mockResolvedValue(completedState);

    await expect(loadElectricPotentialContent('result-1', 10000)).resolves.toBe(content);

    expect(requestDohyenDerivedOutput).not.toHaveBeenCalled();
    expect(getDohyenDerivedOutputContent).toHaveBeenCalledWith(
      'result-1',
      10000,
      expect.objectContaining({ includePieces: true }),
    );
  });

  it('does not create a conversion when the viewer has no analysis state', async () => {
    const missing = { code: 'NOT_FOUND', status: 404, message: 'missing' };
    vi.mocked(getDohyenDerivedOutputState).mockRejectedValue(missing);

    await expect(loadElectricPotentialContent('result-1', 10000)).rejects.toBe(missing);

    expect(requestDohyenDerivedOutput).not.toHaveBeenCalled();
    expect(getDohyenDerivedOutputContent).not.toHaveBeenCalled();
  });

  it('polls again when completed lifecycle content is temporarily 409', async () => {
    vi.useFakeTimers();
    vi.mocked(getDohyenDerivedOutputState).mockResolvedValue(completedState);
    vi.mocked(getDohyenDerivedOutputContent)
      .mockRejectedValueOnce({
        code: 'CONFLICT',
        status: 409,
        message: 'Dohyen 분석 결과가 아직 준비되지 않았습니다.',
      })
      .mockResolvedValueOnce(content);

    const request = loadElectricPotentialContent('result-1', 10000);
    await vi.advanceTimersByTimeAsync(ELECTRIC_POTENTIAL_POLL_MS);

    await expect(request).resolves.toBe(content);
    expect(getDohyenDerivedOutputContent).toHaveBeenCalledTimes(2);
    expect(requestDohyenDerivedOutput).not.toHaveBeenCalled();
    vi.useRealTimers();
  });
});
