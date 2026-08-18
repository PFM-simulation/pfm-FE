import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { authFetch } from '../apiClient';
import {
  loadChunkedVisualizationContent,
  normalizeVisualizationContentManifest,
  type VisualizationContentManifest,
} from './visualizationContentChunks';

vi.mock('../apiClient', async () => {
  const actual = await vi.importActual<typeof import('../apiClient')>('../apiClient');
  return {
    ...actual,
    authFetch: vi.fn(),
  };
});

const encoder = new TextEncoder();

function joinBytes(...parts: Uint8Array[]) {
  const joined = new Uint8Array(parts.reduce((total, part) => total + part.byteLength, 0));
  let offset = 0;
  parts.forEach(part => {
    joined.set(part, offset);
    offset += part.byteLength;
  });
  return joined;
}

function buildManifest(
  contentVersion: string,
  rootContent: string,
  pieceContent: string,
): VisualizationContentManifest {
  const root = encoder.encode(rootContent);
  const piece = encoder.encode(pieceContent);
  return {
    contentVersion,
    chunkSizeBytes: root.byteLength,
    totalSizeBytes: root.byteLength + piece.byteLength,
    totalChunks: 2,
    files: [
      {
        fileRole: 'pvtr',
        filename: 'phase.pvtr',
        offsetBytes: 0,
        sizeBytes: root.byteLength,
        contentEncoding: 'utf-8',
        mediaType: 'application/xml',
      },
      {
        fileRole: 'vtr_piece',
        filename: 'phase_0.vtr',
        offsetBytes: root.byteLength,
        sizeBytes: piece.byteLength,
        contentEncoding: 'utf-8',
        mediaType: 'application/xml',
      },
    ],
  };
}

function chunkResponse(
  bytes: Uint8Array,
  start: number,
  total: number,
  chunkNumber: number,
  totalChunks: number,
  contentVersion: string,
) {
  return new Response(Uint8Array.from(bytes).buffer, {
    status: 200,
    headers: {
      'Content-Type': 'application/octet-stream',
      'Content-Range': `bytes ${start}-${start + bytes.byteLength - 1}/${total}`,
      'X-Content-Version': contentVersion,
      'X-Chunk-Number': String(chunkNumber),
      'X-Total-Chunks': String(totalChunks),
    },
  });
}

function conflictResponse() {
  return new Response(JSON.stringify({
    error: {
      code: 'CONFLICT',
      message: 'Visualization snapshot changed.',
    },
  }), {
    status: 409,
    headers: { 'Content-Type': 'application/json' },
  });
}

function retryableResponse() {
  return new Response(JSON.stringify({
    error: {
      code: 'UPSTREAM_REQUEST_ERROR',
      message: 'Visualization upstream is temporarily unavailable.',
      details: { retryable: true },
    },
  }), {
    status: 502,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('visualization content chunks', () => {
  const authFetchMock = vi.mocked(authFetch);

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('normalizes snake_case and camelCase manifests into one file-range contract', () => {
    const snakeCase = normalizeVisualizationContentManifest({
      content_version: 'direct-v1',
      chunk_size_bytes: 8,
      total_size_bytes: 12,
      total_chunks: 2,
      total_files: 2,
      files: [
        {
          file_role: 'pvtr',
          filename: 'phase.pvtr',
          offset_bytes: 0,
          size_bytes: 4,
          content_encoding: 'utf-8',
          media_type: 'application/xml',
        },
        {
          file_role: 'vtr_piece',
          filename: 'phase_0.vtr',
          offset_bytes: 4,
          size_bytes: 8,
          content_encoding: 'utf-8',
          media_type: 'application/xml',
        },
      ],
    }, 'snake_case');
    const camelCase = normalizeVisualizationContentManifest({
      contentVersion: 'dohyen-v1',
      chunkSizeBytes: 8,
      totalSizeBytes: 12,
      totalChunks: 2,
      totalFiles: 2,
      files: [
        {
          fileRole: 'pvtr',
          filename: 'ElectricPotential_V.pvtr',
          offsetBytes: 0,
          sizeBytes: 4,
          contentEncoding: 'utf-8',
          mediaType: 'application/xml',
        },
        {
          fileRole: 'vtr_piece',
          filename: 'ElectricPotential_V_0.vtr',
          offsetBytes: 4,
          sizeBytes: 8,
          contentEncoding: 'utf-8',
          mediaType: 'application/xml',
        },
      ],
    }, 'camelCase');

    expect(snakeCase).toMatchObject({ contentVersion: 'direct-v1', totalChunks: 2 });
    expect(camelCase).toMatchObject({ contentVersion: 'dohyen-v1', totalChunks: 2 });
  });

  it('loads chunks in order and restores PVTR/VTR files from manifest ranges', async () => {
    const rootContent = '<PVTR />';
    const pieceContent = '<VTR />';
    const root = encoder.encode(rootContent);
    const piece = encoder.encode(pieceContent);
    const manifest = buildManifest('version-1', rootContent, pieceContent);
    authFetchMock
      .mockResolvedValueOnce(chunkResponse(
        root,
        0,
        manifest.totalSizeBytes,
        1,
        2,
        manifest.contentVersion,
      ))
      .mockResolvedValueOnce(chunkResponse(
        piece,
        root.byteLength,
        manifest.totalSizeBytes,
        2,
        2,
        manifest.contentVersion,
      ));

    const loaded = await loadChunkedVisualizationContent({
      loadManifest: async () => manifest,
      buildChunkPath: (snapshot, chunkNumber) => (
        `/content/${chunkNumber}?content_version=${snapshot.contentVersion}`
      ),
    });

    expect(authFetchMock).toHaveBeenNthCalledWith(
      1,
      '/content/1?content_version=version-1',
      { priority: undefined, signal: undefined },
    );
    expect(authFetchMock).toHaveBeenNthCalledWith(
      2,
      '/content/2?content_version=version-1',
      { priority: undefined, signal: undefined },
    );
    expect(loaded.rootFile.content).toBe(rootContent);
    expect(loaded.pieceFiles).toHaveLength(1);
    expect(loaded.pieceFiles[0].content).toBe(pieceContent);
  });

  it('discards received bytes and reloads the manifest after a chunk conflict', async () => {
    const firstRoot = encoder.encode('old-root');
    const firstPiece = encoder.encode('old-piece');
    const secondRoot = encoder.encode('new-root');
    const secondPiece = encoder.encode('new-piece');
    const firstManifest = buildManifest('version-1', 'old-root', 'old-piece');
    const secondManifest = buildManifest('version-2', 'new-root', 'new-piece');
    const loadManifest = vi.fn()
      .mockResolvedValueOnce(firstManifest)
      .mockResolvedValueOnce(secondManifest);
    authFetchMock
      .mockResolvedValueOnce(chunkResponse(
        firstRoot,
        0,
        firstManifest.totalSizeBytes,
        1,
        2,
        firstManifest.contentVersion,
      ))
      .mockResolvedValueOnce(conflictResponse())
      .mockResolvedValueOnce(chunkResponse(
        secondRoot,
        0,
        secondManifest.totalSizeBytes,
        1,
        2,
        secondManifest.contentVersion,
      ))
      .mockResolvedValueOnce(chunkResponse(
        secondPiece,
        secondRoot.byteLength,
        secondManifest.totalSizeBytes,
        2,
        2,
        secondManifest.contentVersion,
      ));

    const loaded = await loadChunkedVisualizationContent({
      loadManifest,
      buildChunkPath: (snapshot, chunkNumber) => (
        `/content/${chunkNumber}?content_version=${snapshot.contentVersion}`
      ),
    });

    expect(loadManifest).toHaveBeenCalledTimes(2);
    expect(authFetchMock).toHaveBeenCalledTimes(4);
    expect(loaded.manifest.contentVersion).toBe('version-2');
    expect(loaded.rootFile.content).toBe('new-root');
    expect(loaded.pieceFiles[0].content).toBe('new-piece');
    expect(joinBytes(firstRoot, firstPiece)).not.toEqual(joinBytes(secondRoot, secondPiece));
  });

  it('retries a retryable binary chunk response before continuing', async () => {
    vi.useFakeTimers();
    const content = encoder.encode('<PVTR />');
    const manifest: VisualizationContentManifest = {
      contentVersion: 'version-1',
      chunkSizeBytes: content.byteLength,
      totalSizeBytes: content.byteLength,
      totalChunks: 1,
      files: [{
        fileRole: 'pvtr',
        filename: 'phase.pvtr',
        offsetBytes: 0,
        sizeBytes: content.byteLength,
        contentEncoding: 'utf-8',
        mediaType: 'application/xml',
      }],
    };
    authFetchMock
      .mockResolvedValueOnce(retryableResponse())
      .mockResolvedValueOnce(chunkResponse(
        content,
        0,
        content.byteLength,
        1,
        1,
        manifest.contentVersion,
      ));

    const pending = loadChunkedVisualizationContent({
      loadManifest: async () => manifest,
      buildChunkPath: () => '/content/1?content_version=version-1',
    });
    await vi.runAllTimersAsync();

    await expect(pending).resolves.toMatchObject({
      rootFile: { content: '<PVTR />' },
    });
    expect(authFetchMock).toHaveBeenCalledTimes(2);
  });

  it('rejects chunk headers that do not match the manifest', async () => {
    const content = encoder.encode('<PVTR />');
    const manifest: VisualizationContentManifest = {
      contentVersion: 'version-1',
      chunkSizeBytes: content.byteLength,
      totalSizeBytes: content.byteLength,
      totalChunks: 1,
      files: [{
        fileRole: 'pvtr',
        filename: 'phase.pvtr',
        offsetBytes: 0,
        sizeBytes: content.byteLength,
        contentEncoding: 'utf-8',
        mediaType: 'application/xml',
      }],
    };
    authFetchMock.mockResolvedValue(chunkResponse(
      content,
      0,
      content.byteLength,
      1,
      1,
      'different-version',
    ));

    await expect(loadChunkedVisualizationContent({
      loadManifest: async () => manifest,
      buildChunkPath: () => '/content/1?content_version=version-1',
    })).rejects.toThrow('시각화 content chunk 응답 형식이 올바르지 않습니다.');
    expect(authFetchMock).toHaveBeenCalledTimes(1);
  });
});
