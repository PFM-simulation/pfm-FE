import { afterEach, expect, it, vi } from 'vitest';
import { authFetch } from '@/lib/apiClient';
import { loadChunkedVisualizationContent, normalizeVisualizationContentManifest } from '@/lib/api/visualizationContentChunks';
import { isActiveJobStatus, isTerminalJobStatus } from '@/lib/api/jobs';
import { pickLatestActiveJob } from '@/components/pages/simulation/simulation2/workflowMappers';

vi.mock('@/lib/apiClient', async original => ({ ...await original<object>(), authFetch: vi.fn() }));
afterEach(() => vi.clearAllMocks());
const xml = '<VTKFile type="RectilinearGrid"/>';
const version = 'a'.repeat(64);
const manifest = {
  content_version: version, chunk_size_bytes: 65536, total_size_bytes: xml.length, total_chunks: 1, total_files: 1,
  files: [{ filename: 'run/frame.vtr', file_role: 'vtr_piece', offset_bytes: 0, size_bytes: xml.length, content_encoding: 'utf-8', media_type: 'application/xml' }],
};

it('loads an original standalone VTR as the root without synthesizing a parallel wrapper', async () => {
  const normalized = normalizeVisualizationContentManifest(manifest, 'snake_case');
  vi.mocked(authFetch).mockResolvedValue(new Response(xml, { headers: {
    'Content-Type': 'application/octet-stream', 'X-Content-Version': version, 'X-Chunk-Number': '1', 'X-Total-Chunks': '1',
    'Content-Range': `bytes 0-${xml.length - 1}/${xml.length}`,
  } }));
  const loaded = await loadChunkedVisualizationContent({ loadManifest: async () => normalized, buildChunkPath: () => '/chunk' });
  expect(loaded.rootFile.filename).toBe('run/frame.vtr');
  expect(loaded.rootFile.content).toBe(xml);
  expect(loaded.pieceFiles).toEqual([]);
});

it('rejects several pieces without a root manifest', () => {
  expect(() => normalizeVisualizationContentManifest({ ...manifest, total_size_bytes: xml.length * 2, total_files: 2,
    files: [...manifest.files, { ...manifest.files[0], filename: 'other.vtr', offset_bytes: xml.length }],
  }, 'snake_case')).toThrow();
});

it('treats uploads as immutable stored results, never active solver jobs', () => {
  expect(isActiveJobStatus('imported')).toBe(false);
  expect(isTerminalJobStatus('imported')).toBe(true);
  expect(pickLatestActiveJob([{ status: 'imported', submittedAt: '2026-10-20T00:00:00Z' }])).toBeUndefined();
});
