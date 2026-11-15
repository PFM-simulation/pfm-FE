import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { webcrypto } from 'node:crypto';
import { fetchComparisonImage, getLiteratureComparison, listComparisonImages, safeLiteratureUrl, saveLiteratureComparison, uploadComparisonImage } from '@/lib/api/literatureComparison';
import { resultId, literatureWorkspace, simulationImage, literatureImage } from './fixtures/literatureComparison';
import image from './fixtures/literatureImage.json';

beforeEach(() => {
  sessionStorage.setItem('access_token', 'local-test-token');
  vi.stubGlobal('crypto', webcrypto);
});
afterEach(() => { vi.unstubAllGlobals(); sessionStorage.clear(); });

it('uses scoped routes, exact immutable pins and a compare-and-swap alignment revision', async () => {
  const fetcher = vi.fn().mockImplementation(async (url: string, options?: RequestInit) => {
    if (url.endsWith('/comparison-images') && options?.method === 'POST') return Response.json(simulationImage);
    if (url.endsWith('/comparison-images')) return Response.json({ items: [simulationImage, literatureImage] });
    return Response.json(literatureWorkspace);
  });
  vi.stubGlobal('fetch', fetcher);
  expect(await getLiteratureComparison(resultId, new AbortController().signal)).toEqual(literatureWorkspace);
  expect(await listComparisonImages(resultId, new AbortController().signal)).toEqual([simulationImage, literatureImage]);
  const upload = { kind: 'simulation' as const, imageDataUrl: image.dataUrl, capture: simulationImage.capture! };
  await uploadComparisonImage(resultId, upload, new AbortController().signal);
  await saveLiteratureComparison(resultId, 2, literatureWorkspace.selection!, new AbortController().signal);
  expect(fetcher.mock.calls[2][0]).toBe(`/api/v1/results/${resultId}/comparison-images`);
  expect(JSON.parse(fetcher.mock.calls[2][1].body)).toEqual(upload);
  expect(JSON.parse(fetcher.mock.calls[3][1].body)).toEqual({ expectedRevision: 2, selection: literatureWorkspace.selection });
});

it.each([
  { contentUrl: 'https://attacker.test/image.png' }, { resultId: 'another-result' },
  { byteSize: 1_048_577 }, { width: 1601 }, { sha256: 'bad' }, { capture: null },
])('rejects unbound or malformed image metadata %j', async change => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ items: [{ ...simulationImage, ...change }] })));
  await expect(listComparisonImages(resultId, new AbortController().signal)).rejects.toThrow();
});

it('rejects saved alignment with crossed asset identities or out-of-bounds crop', async () => {
  for (const change of [
    { literatureImageId: simulationImage.assetId },
    { literatureView: { rotation: 0, zoom: 1, crop: { x: 0.8, y: 0, width: 0.5, height: 1 } } },
  ]) {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ ...literatureWorkspace, selection: { ...literatureWorkspace.selection, ...change } })));
    await expect(getLiteratureComparison(resultId, new AbortController().signal)).rejects.toThrow();
  }
});

it('fetches authenticated image bytes only through the fixed API path and verifies SHA-256', async () => {
  const bytes = Buffer.from(image.dataUrl.split(',')[1], 'base64');
  const fetcher = vi.fn().mockResolvedValue(new Response(bytes, { headers: { 'Content-Type': 'image/png' } }));
  vi.stubGlobal('fetch', fetcher);
  const blob = await fetchComparisonImage(literatureImage, new AbortController().signal);
  expect(blob.size).toBe(image.byteSize);
  expect(fetcher.mock.calls[0][0]).toBe(literatureImage.contentUrl);
  expect(fetcher.mock.calls[0][1].redirect).toBe('error');
  expect(new Headers(fetcher.mock.calls[0][1].headers).get('authorization')).toBe('Bearer local-test-token');
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(bytes, { headers: { 'Content-Type': 'image/png' } })));
  await expect(fetchComparisonImage({ ...literatureImage, sha256: 'f'.repeat(64) }, new AbortController().signal)).rejects.toThrow(/differs/);
});

it.each(['javascript:alert(1)', 'data:text/html,test', 'https://user:secret@example.org/x', 'file:///tmp/x'])('never exposes unsafe source links: %s', url => {
  expect(safeLiteratureUrl(url)).toBeNull();
});

it('accepts informative HTTP(S) links without fetching them', () => {
  expect(safeLiteratureUrl('https://example.org/paper#fig2')).toBe('https://example.org/paper#fig2');
});
