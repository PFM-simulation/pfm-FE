import { apiRequest } from '../apiClient';

export interface ResultImportManifest {
  importId: string;
  sessionId: string;
  title: string;
  frames: Array<{ outputTimestep: number; rootFile: string }>;
}

export interface ResultImportResponse {
  resultId: string;
  simulationId: string;
  jobId: string;
  sourceType: 'uploaded';
  fields: string[];
  outputTimesteps: number[];
  totalSizeBytes: number;
  totalFiles: number;
}

/** Explicit persistence only. Multipart filenames retain the XML's relative source identity. */
export function importResult(manifest: ResultImportManifest, files: Array<{ path: string; file: File }>, signal?: AbortSignal): Promise<ResultImportResponse> {
  const body = new FormData();
  body.append('manifest', JSON.stringify(manifest));
  for (const { path, file } of files) body.append('files', file, path);
  return apiRequest('/api/v1/result-imports', { method: 'POST', body, signal, timeoutMs: 240_000 });
}
