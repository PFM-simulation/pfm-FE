import { afterEach, expect, it, vi } from 'vitest';
import config from '../next.config';
import { RESULT_ARCHIVE_MAX_BYTES } from '@/lib/api/resultArchives';
afterEach(() => vi.unstubAllEnvs());
it('keeps a complete bounded multipart archive when Next buffers an external rewrite', () => {
  // The shared proxy also carries larger Lab files. Archive limits belong to
  // the archive adapter/API, independently exercised in ResultArchiveIndependent.
  expect(config.experimental?.middlewareClientMaxBodySize).toBeGreaterThanOrEqual(RESULT_ARCHIVE_MAX_BYTES + 65536);
});
it('routes upload and binary export around the function body limit while preserving backend authentication', async () => {
  vi.stubEnv('NEXT_PUBLIC_PFM_API_URL', 'https://api.example.test/api/v1/');
  const rules = await config.rewrites!();
  if (Array.isArray(rules)) throw new Error('Expected beforeFiles rewrites');
  const upload = rules.beforeFiles.find(r => r.source === '/api/v1/result-archive-imports')!;
  expect(upload.destination).toBe('https://api.example.test/api/v1/result-archive-imports');
  expect(upload.has).toEqual([{ type: 'header', key: 'content-type', value: 'multipart/form-data.*' }]);
  expect(rules.beforeFiles.find(r => r.source === '/api/v1/results/:resultId/archives')?.destination).toBe('https://api.example.test/api/v1/results/:resultId/archives');
});
