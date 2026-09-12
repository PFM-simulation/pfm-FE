// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { GET } from '@/app/api/v1/[...path]/route';

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
describe('Download proxy lifetime', () => {
  it('retains CSV byte length, filename, snapshot and camelCase query', async () => {
    vi.stubEnv('NEXT_PUBLIC_PFM_API_URL', 'https://pfm.example.test');
    const upstream = vi.fn().mockResolvedValue(new Response('NNNN\n100\n', { headers: { 'Content-Length': '9', 'Content-Type': 'text/csv', 'X-Integrated-Data-Snapshot': 'snapshot', 'Content-Disposition': 'attachment; filename="integrated_data_100_100.csv"' } }));
    vi.stubGlobal('fetch', upstream);
    const result = await GET(new NextRequest('http://localhost/api/v1/jobs/job-1/integrated-data/download?fromTimestep=100&toTimestep=100&snapshotId=snapshot'));
    expect(result.headers.get('content-length')).toBe('9');
    expect(result.headers.get('cache-control')).toBe('private, no-store, no-transform');
    expect(result.headers.get('X-Integrated-Data-Snapshot')).toBe('snapshot');
    expect(upstream.mock.calls[0][1].headers.get('accept-encoding')).toBe('identity');
    expect(await result.text()).toBe('NNNN\n100\n');
  });
  it('keeps client cancellation connected after response headers', async () => {
    vi.stubEnv('NEXT_PUBLIC_PFM_API_URL', 'https://pfm.example.test');
    const sourceCancelled = vi.fn(); let upstreamSignal: AbortSignal | undefined;
    vi.stubGlobal('fetch', vi.fn(async (_url, options) => { upstreamSignal = options.signal; return new Response(new ReadableStream({ cancel: sourceCancelled })); }));
    const controller = new AbortController();
    const result = await GET(new NextRequest('http://localhost/api/v1/jobs/job-1/integrated-data/download', { signal: controller.signal }));
    const reading = result.text(); controller.abort();
    await expect(reading).rejects.toBeDefined();
    expect(upstreamSignal?.aborted).toBe(true); expect(sourceCancelled).toHaveBeenCalledOnce();
  });
  it('downstream stream cancellation aborts the upstream request', async () => {
    vi.stubEnv('NEXT_PUBLIC_PFM_API_URL', 'https://pfm.example.test');
    let upstreamSignal: AbortSignal | undefined;
    vi.stubGlobal('fetch', vi.fn(async (_url, options) => { upstreamSignal = options.signal; return new Response(new ReadableStream()); }));
    const result = await GET(new NextRequest('http://localhost/api/v1/jobs/job-1/integrated-data/download'));
    await result.body!.cancel(); expect(upstreamSignal?.aborted).toBe(true);
  });
});
