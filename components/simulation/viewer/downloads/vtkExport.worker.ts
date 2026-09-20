import { computeVtkExportFrame } from './vtkExportCompute';
import type { VtkRectilinearPointCloud } from '../vtkRectilinearPointCloud';
import type { VtkExportRequest } from './vtkDownloadTypes';
import { vtkExportTextChunks } from './vtkExportSerialize';
import { DOWNLOAD_MAX_BYTES, downloadSizeMessage } from '@/lib/downloadLimits';

self.onmessage = (event: MessageEvent<{ model: VtkRectilinearPointCloud; request: VtkExportRequest; timestep: number; baseline: Record<string, number | null> | null; format: 'csv' | 'json' }>) => {
  try {
    const { model, request, timestep, baseline } = event.data;
    const result = computeVtkExportFrame(model, request, timestep, baseline);
    if (baseline === null && event.data.format === 'csv') result.frame.results.configuration = request.settings;
    const chunks: Blob[] = [];
    let size = 0;
    for (const text of vtkExportTextChunks(result.frame, event.data.format)) {
      const chunk = new Blob([text]); size += chunk.size;
      if (size > DOWNLOAD_MAX_BYTES) throw new Error(downloadSizeMessage());
      chunks.push(chunk);
    }
    self.postMessage({ blob: new Blob(chunks), baseline: result.baseline });
  } catch (error) { self.postMessage({ error: error instanceof Error ? error.message : '분석을 계산할 수 없습니다.' }); }
};
