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
        priority: undefined,
        signal: undefined,
      },
    );
  });

  it('gets lifecycle state through the Dohyen endpoint', async () => {
    vi.mocked(apiRequest).mockResolvedValue({ status: 'completed' });

    await getDohyenDerivedOutputState('result 1', 20000);

    expect(apiRequest).toHaveBeenCalledWith(
      '/api/v1/results/result%201/derived-outputs/dohyen/20000',
      { priority: undefined, signal: undefined },
    );
  });

  it('adapts the dedicated camelCase Dohyen content DTO for the VTK viewer', async () => {
    vi.mocked(apiRequest).mockResolvedValue({
      tool: 'dohyen',
      sourceTimestep: 20000,
      field: 'ElectricPotential_V',
      physicalTime: 0.5,
      filename: 'ElectricPotential_V_00020000.pvtr',
      content: '<VTKFile />',
      contentEncoding: 'utf-8',
      mediaType: 'application/xml',
      sizeBytes: 11,
      pieceFiles: [
        {
          fileRole: 'vtr_piece',
          filename: 'ElectricPotential_V_00020000_0000.vtr',
          content: '<VTKFile piece="0" />',
          contentEncoding: 'utf-8',
          mediaType: 'application/xml',
          sizeBytes: 21,
        },
      ],
      totalPieceFiles: 1,
    });

    await expect(
      getDohyenDerivedOutputContent('result 1', 20000, { includePieces: true }),
    ).resolves.toEqual({
      field: 'ElectricPotential_V',
      timestep: 20000,
      physical_time: 0.5,
      filename: 'ElectricPotential_V_00020000.pvtr',
      content: '<VTKFile />',
      content_encoding: 'utf-8',
      media_type: 'application/xml',
      size_bytes: 11,
      piece_files: [
        {
          file_role: 'vtr_piece',
          filename: 'ElectricPotential_V_00020000_0000.vtr',
          content: '<VTKFile piece="0" />',
          content_encoding: 'utf-8',
          media_type: 'application/xml',
          size_bytes: 21,
        },
      ],
      total_piece_files: 1,
    });

    expect(apiRequest).toHaveBeenCalledWith(
      '/api/v1/results/result%201/derived-outputs/dohyen/20000/content?includePieces=true',
      { priority: undefined, signal: undefined },
    );
  });
});
