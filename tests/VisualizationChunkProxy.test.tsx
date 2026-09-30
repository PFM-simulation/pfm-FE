// @vitest-environment node
import { createServer, type Server } from 'node:http';
import { gzipSync } from 'node:zlib';
import { afterEach, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { GET } from '@/app/api/v1/[...path]/route';

const servers: Server[] = [];
afterEach(async () => {
  vi.unstubAllEnvs();
  await Promise.all(servers.splice(0).map(server => new Promise<void>(resolve => {
    server.closeAllConnections();
    server.close(() => resolve());
  })));
});

async function listen(server: Server): Promise<string> {
  servers.push(server);
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Missing fixture port');
  return `http://127.0.0.1:${address.port}`;
}

it.each(['fields/SI/timesteps/0', 'derived-outputs/dohyen/0'])(
  'preserves gzip and original wire bytes, headers, query, and authentication for %s', async resource => {
    const body = Buffer.from('<VTKFile>' + '가나다'.repeat(200) + '</VTKFile>');
    const compressed = gzipSync(body);
    const requests: Array<{ url: string; authorization?: string }> = [];
    const origin = await listen(createServer((request, response) => {
      requests.push({ url: request.url!, authorization: request.headers.authorization });
      const gzip = new URL(request.url!, 'http://localhost').searchParams.get('gzip') === 'true';
      const wire = gzip ? compressed : body;
      response.writeHead(200, { 'Content-Type': 'application/octet-stream',
        'Content-Length': wire.length, ...(gzip ? { 'Content-Encoding': 'gzip' } : {}),
        'Content-Range': `bytes 0-${body.length - 1}/${body.length}`,
        'X-Content-Version': 'snapshot', 'X-Chunk-Number': '1', 'X-Total-Chunks': '1',
        'X-New-Access-Token': 'fixture-token' });
      response.end(wire);
    }));
    vi.stubEnv('NEXT_PUBLIC_PFM_API_URL', origin);
    for (const gzip of [true, false]) {
      const path = `/api/v1/results/result/${resource}/content/1?content_version=snapshot&gzip=${gzip}`;
      const result = await GET(new NextRequest(`http://localhost${path}`, { headers: { Authorization: 'Bearer fixture' } }));
      expect(Buffer.from(await result.arrayBuffer())).toEqual(gzip ? compressed : body);
      expect(result.headers.get('content-encoding')).toBe(gzip ? 'gzip' : null);
      expect(result.headers.get('content-length')).toBe(String(gzip ? compressed.length : body.length));
      expect(result.headers.get('content-range')).toBe(`bytes 0-${body.length - 1}/${body.length}`);
      expect(result.headers.get('x-new-access-token')).toBe('fixture-token');
      expect(result.headers.get('cache-control')).toContain('no-transform');
      expect(result.headers.get('connection')).toBeNull();
      expect(requests.at(-1)).toEqual({ url: path, authorization: 'Bearer fixture' });
    }
  },
);

it('returns JSON errors without inventing gzip encoding', async () => {
  const origin = await listen(createServer((_request, response) => {
    response.writeHead(409, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ error: { code: 'CONFLICT', message: 'Snapshot changed' } }));
  }));
  vi.stubEnv('NEXT_PUBLIC_PFM_API_URL', origin);
  const result = await GET(new NextRequest('http://localhost/api/v1/results/result/fields/SI/timesteps/0/content/1?gzip=true'));
  expect(result.status).toBe(409);
  expect(result.headers.get('content-encoding')).toBeNull();
  expect(await result.json()).toMatchObject({ error: { code: 'CONFLICT' } });
});

it('aborts the raw upstream socket when the browser cancels after headers', async () => {
  const disconnected = vi.fn();
  const origin = await listen(createServer((_request, response) => {
    response.on('close', disconnected);
    response.writeHead(200, { 'Content-Type': 'application/octet-stream' });
    response.write('partial');
  }));
  vi.stubEnv('NEXT_PUBLIC_PFM_API_URL', origin);
  const controller = new AbortController();
  const result = await GET(new NextRequest('http://localhost/api/v1/results/result/fields/SI/timesteps/0/content/1', { signal: controller.signal }));
  const reading = result.text();
  controller.abort();
  await expect(reading).rejects.toBeDefined();
  await vi.waitFor(() => expect(disconnected).toHaveBeenCalledOnce());
});
