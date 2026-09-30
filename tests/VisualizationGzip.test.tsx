// @vitest-environment node
import { createServer } from 'node:http';
import { gzipSync } from 'node:zlib';
import { afterEach, expect, it, vi } from 'vitest';
import { authFetch } from '@/lib/apiClient';
import { requestVisualizationManifest } from '@/lib/api/visualizationManifestRequests';
import { getResultFieldTimestepContent } from '@/lib/api/results';
import { getDohyenDerivedOutputContent } from '@/lib/api/resultDerivedOutputs';
import { getVisualizationTransferGzip, setVisualizationTransferGzip } from '@/lib/api/visualizationTransferSettings';

vi.mock('@/lib/apiClient', async original => ({ ...await original<typeof import('@/lib/apiClient')>(), authFetch: vi.fn() }));
vi.mock('@/lib/api/visualizationManifestRequests', () => ({ requestVisualizationManifest: vi.fn() }));
afterEach(() => { setVisualizationTransferGzip(true); vi.clearAllMocks(); });

it('defaults to gzip without a browser profile', () => { expect(getVisualizationTransferGzip()).toBe(true); });

it.each(['normal', 'dohyen'])('receives real gzip or identity bytes for %s without double decompression', async kind => {
  const xml = '<VTKFile>' + '가나다'.repeat(200) + '</VTKFile>';
  const body = Buffer.from(xml), version = 'a'.repeat(64);
  const requests: URL[] = [];
  const server = createServer((req, res) => {
    const url = new URL(req.url!, 'http://localhost'); requests.push(url);
    const gzip = url.searchParams.get('gzip') === 'true';
    const wire = gzip ? gzipSync(body) : body;
    res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': wire.length,
      ...(gzip ? { 'Content-Encoding': 'gzip' } : {}), 'Content-Range': `bytes 0-${body.length - 1}/${body.length}`,
      'X-Content-Version': version, 'X-Chunk-Number': '1', 'X-Total-Chunks': '1' });
    res.end(wire);
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('No server port');
  vi.mocked(authFetch).mockImplementation((path, init) => fetch(`http://127.0.0.1:${address.port}${path}`, init));
  const file = { filename: 'root.pvtr' };
  vi.mocked(requestVisualizationManifest).mockResolvedValue(kind === 'normal' ? {
    field: 'SI', timestep: 0, physical_time: 0, content_version: version, chunk_size_bytes: 65536,
    total_size_bytes: body.length, total_chunks: 1, total_files: 1,
    files: [{ ...file, file_role: 'pvtr', offset_bytes: 0, size_bytes: body.length, content_encoding: 'utf-8', media_type: 'application/xml' }],
  } : { tool: 'dohyen', sourceTimestep: 0, field: 'ElectricPotential_V', physicalTime: 0,
    contentVersion: version, chunkSizeBytes: 65536, totalSizeBytes: body.length, totalChunks: 1, totalFiles: 1,
    files: [{ ...file, fileRole: 'pvtr', offsetBytes: 0, sizeBytes: body.length, contentEncoding: 'utf-8', mediaType: 'application/xml' }],
  });
  try {
    for (const enabled of [true, false]) {
      setVisualizationTransferGzip(enabled);
      const result = kind === 'normal' ? await getResultFieldTimestepContent('r', 'SI', 0) : await getDohyenDerivedOutputContent('r', 0);
      expect(result.content).toBe(xml);
      expect(requests.at(-1)?.searchParams.get('gzip')).toBe(String(enabled));
      expect(requests.at(-1)?.searchParams.get('content_version')).toBe(version);
    }
  } finally { await new Promise<void>(resolve => server.close(() => resolve())); }
});
