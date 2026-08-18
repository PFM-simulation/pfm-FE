import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiRequest, authFetch } from '../apiClient';
import {
  getDohyenDerivedOutputContent,
  getDohyenDerivedOutputState,
  requestDohyenDerivedOutput,
} from './resultDerivedOutputs';

vi.mock('../apiClient', async () => {
  const actual = await vi.importActual<typeof import('../apiClient')>('../apiClient');
  return {
    ...actual,
    apiRequest: vi.fn(),
    authFetch: vi.fn(),
  };
});

describe('result derived output API', () => {
  const completedState = {
    outputTimestep: 10000,
    physicalTime: null,
    status: 'completed',
    createdAt: '2026-08-07T00:00:00Z',
    updatedAt: '2026-08-07T00:00:01Z',
    startedAt: null,
    completedAt: '2026-08-07T00:00:01Z',
    errorCode: null,
    errorMessage: null,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('requests ElectricPotential analysis with the actual output timestep', async () => {
    vi.mocked(apiRequest).mockResolvedValue(completedState);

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
    vi.mocked(apiRequest).mockResolvedValue({
      ...completedState,
      outputTimestep: 20000,
    });

    await getDohyenDerivedOutputState('result 1', 20000);

    expect(apiRequest).toHaveBeenCalledWith(
      '/api/v1/results/result%201/derived-outputs/dohyen/20000',
      { priority: undefined, signal: undefined },
    );
  });

  it('returns only the documented lifecycle fields', async () => {
    vi.mocked(apiRequest).mockResolvedValue({
      ...completedState,
      internalContentUrl: 'https://internal.invalid/private',
    });

    await expect(
      getDohyenDerivedOutputState('result-1', 10000),
    ).resolves.toEqual(completedState);
  });

  it('loads the dedicated Dohyen manifest and restores its VTK files from chunks', async () => {
    const encoder = new TextEncoder();
    const rootContent = '<VTKFile />';
    const pieceContent = '<VTKFile piece="0" />';
    const rootBytes = encoder.encode(rootContent);
    const pieceBytes = encoder.encode(pieceContent);
    const totalSize = rootBytes.byteLength + pieceBytes.byteLength;
    vi.mocked(apiRequest).mockResolvedValue({
      tool: 'dohyen',
      sourceTimestep: 20000,
      field: 'ElectricPotential_V',
      physicalTime: 0.5,
      contentVersion: 'dohyen-v1',
      chunkSizeBytes: rootBytes.byteLength,
      totalSizeBytes: totalSize,
      totalChunks: 2,
      totalFiles: 2,
      files: [
        {
          fileRole: 'pvtr',
          filename: 'ElectricPotential_V_00020000.pvtr',
          offsetBytes: 0,
          sizeBytes: rootBytes.byteLength,
          contentEncoding: 'utf-8',
          mediaType: 'application/xml',
        },
        {
          fileRole: 'vtr_piece',
          filename: 'ElectricPotential_V_00020000_0000.vtr',
          offsetBytes: rootBytes.byteLength,
          sizeBytes: pieceBytes.byteLength,
          contentEncoding: 'utf-8',
          mediaType: 'application/xml',
        },
      ],
    });
    vi.mocked(authFetch)
      .mockResolvedValueOnce(new Response(Uint8Array.from(rootBytes).buffer, {
        status: 200,
        headers: {
          'Content-Type': 'application/octet-stream',
          'Content-Range': `bytes 0-${rootBytes.byteLength - 1}/${totalSize}`,
          'X-Content-Version': 'dohyen-v1',
          'X-Chunk-Number': '1',
          'X-Total-Chunks': '2',
        },
      }))
      .mockResolvedValueOnce(new Response(Uint8Array.from(pieceBytes).buffer, {
        status: 200,
        headers: {
          'Content-Type': 'application/octet-stream',
          'Content-Range': `bytes ${rootBytes.byteLength}-${totalSize - 1}/${totalSize}`,
          'X-Content-Version': 'dohyen-v1',
          'X-Chunk-Number': '2',
          'X-Total-Chunks': '2',
        },
      }));

    await expect(
      getDohyenDerivedOutputContent('result 1', 20000, { includePieces: true }),
    ).resolves.toEqual({
      field: 'ElectricPotential_V',
      timestep: 20000,
      physical_time: 0.5,
      filename: 'ElectricPotential_V_00020000.pvtr',
      content: rootContent,
      content_encoding: 'utf-8',
      media_type: 'application/xml',
      size_bytes: rootBytes.byteLength,
      piece_files: [
        {
          file_role: 'vtr_piece',
          filename: 'ElectricPotential_V_00020000_0000.vtr',
          content: pieceContent,
          content_encoding: 'utf-8',
          media_type: 'application/xml',
          size_bytes: pieceBytes.byteLength,
        },
      ],
      total_piece_files: 1,
    });

    expect(apiRequest).toHaveBeenCalledWith(
      '/api/v1/results/result%201/derived-outputs/dohyen/20000/content',
      { priority: undefined, signal: undefined },
    );
    expect(authFetch).toHaveBeenNthCalledWith(
      1,
      '/api/v1/results/result%201/derived-outputs/dohyen/20000/content/1?content_version=dohyen-v1',
      { priority: undefined, signal: undefined },
    );
    expect(authFetch).toHaveBeenNthCalledWith(
      2,
      '/api/v1/results/result%201/derived-outputs/dohyen/20000/content/2?content_version=dohyen-v1',
      { priority: undefined, signal: undefined },
    );
  });

  it('rejects a lifecycle response for a different output timestep', async () => {
    vi.mocked(apiRequest).mockResolvedValue(completedState);

    await expect(getDohyenDerivedOutputState('result-1', 20000)).rejects.toThrow(
      'Dohyen lifecycle 응답 형식이 올바르지 않습니다.',
    );
  });

  it('rejects the legacy one-shot snake_case content payload', async () => {
    vi.mocked(apiRequest).mockResolvedValue({
      tool: 'dohyen',
      source_timestep: 20000,
      field: 'ElectricPotential_V',
      physical_time: null,
      filename: 'ElectricPotential_V_00020000.pvtr',
      content: '<VTKFile />',
      content_encoding: 'utf-8',
      media_type: 'application/xml',
      size_bytes: 11,
      piece_files: [],
      total_piece_files: 0,
    });

    await expect(
      getDohyenDerivedOutputContent('result-1', 20000, { includePieces: true }),
    ).rejects.toThrow('Dohyen content 응답 형식이 올바르지 않습니다.');
  });

  it('rejects legacy nested piece payloads instead of treating them as a manifest', async () => {
    vi.mocked(apiRequest).mockResolvedValue({
      tool: 'dohyen',
      sourceTimestep: 20000,
      field: 'ElectricPotential_V',
      physicalTime: null,
      filename: 'ElectricPotential_V_00020000.pvtr',
      content: '<VTKFile />',
      contentEncoding: 'utf-8',
      mediaType: 'application/xml',
      sizeBytes: 11,
      pieceFiles: [
        {
          file_role: 'vtr_piece',
          filename: 'ElectricPotential_V_00020000_0000.vtr',
          content: '<VTKFile piece="0" />',
          content_encoding: 'utf-8',
          media_type: 'application/xml',
          size_bytes: 21,
        },
      ],
      totalPieceFiles: 1,
    });

    await expect(
      getDohyenDerivedOutputContent('result-1', 20000, { includePieces: true }),
    ).rejects.toThrow('Dohyen content 응답 형식이 올바르지 않습니다.');
  });
});
