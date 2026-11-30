import { afterEach, expect, it, vi } from 'vitest';
import nextConfig from '../next.config';
import { apiRequest } from '@/lib/apiClient';
import { prepareExperimentDownload, saveExperiment } from '@/lib/api/experiments';

vi.mock('@/lib/apiClient', () => ({ apiRequest: vi.fn(), authFetch: vi.fn() }));
afterEach(() => { vi.resetAllMocks(); vi.unstubAllEnvs(); });

it('keeps the download form on the frontend origin even when backend DNS is private', async () => {
  vi.stubEnv('NEXT_PUBLIC_PFM_API_URL', 'http://api.internal.invalid:8000/api/v1');
  vi.mocked(apiRequest).mockResolvedValue({ token: 'temporary' });
  const download = await prepareExperimentDownload('save-a');
  expect(download).toEqual({ action: '/api/v1/experiment-saves/save-a/download', token: 'temporary' });
  expect(apiRequest).toHaveBeenCalledWith('/api/v1/experiment-saves/save-a/download-ticket', expect.objectContaining({ method: 'POST' }));
  const rewrites = await nextConfig.rewrites!();
  expect(!Array.isArray(rewrites) && rewrites.beforeFiles).toContainEqual({
    source: '/api/v1/experiment-saves/:saveId/download', destination: 'http://api.internal.invalid:8000/api/v1/experiment-saves/:saveId/download' });
});

it('posts the same complete save body using the standard authenticated API adapter', async () => {
  const body = { saveId: 'id', title: 'title', selection: {} as never, screenshotPng: 'png', presentation: { renderMode: 'surface' } };
  await saveExperiment(body);
  expect(apiRequest).toHaveBeenCalledWith('/api/v1/experiment-saves', expect.objectContaining({ method: 'POST', body: JSON.stringify(body), timeoutMs: 60000 }));
});
