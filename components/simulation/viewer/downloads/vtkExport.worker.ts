import { computeVtkExportFrame } from './vtkExportCompute';
import type { VtkRectilinearPointCloud } from '../vtkRectilinearPointCloud';
import type { VtkExportRequest } from './vtkDownloadTypes';
import { isRp2ValuesCsv, rp2ValuesCsvChunks, vtkExportTextChunks } from './vtkExportSerialize';
import { encodeDownloadChunks } from '@/lib/downloads/chunks';
import { DOWNLOAD_MAX_BYTES, downloadSizeMessage } from '@/lib/downloadLimits';

let acknowledge: (() => void) | null = null;

self.onmessage = async (event: MessageEvent<{ model: VtkRectilinearPointCloud; request: VtkExportRequest; timestep: number; baseline: Record<string, number | null> | null; format: 'csv' | 'json'; stream?: boolean; ack?: boolean }>) => {
  if (event.data.ack) { acknowledge?.(); acknowledge = null; return; }
  try {
    const { model, request, timestep, baseline } = event.data;
    const compactRp2 = isRp2ValuesCsv(request, event.data.format);
    const result = compactRp2 ? null : computeVtkExportFrame(model, request, timestep, baseline);
    if (result && baseline === null && event.data.format === 'csv') result.frame.results.configuration = request.settings;
    const textChunks = compactRp2 ? rp2ValuesCsvChunks(model, timestep) : vtkExportTextChunks(result!.frame, event.data.format);
    const nextBaseline = result?.baseline ?? baseline ?? {};
    if (event.data.stream) {
      let size = 0;
      for (const chunk of encodeDownloadChunks(textChunks)) {
        size += chunk.byteLength;
        if (size > DOWNLOAD_MAX_BYTES) throw new Error(downloadSizeMessage());
        const consumed = new Promise<void>(resolve => { acknowledge = resolve; });
        self.postMessage({ chunk }, { transfer: [chunk.buffer] });
        await consumed;
      }
      self.postMessage({ done: true, baseline: nextBaseline });
      return;
    }
    const chunks: Blob[] = [];
    let size = 0;
    for (const text of textChunks) {
      const chunk = new Blob([text]); size += chunk.size;
      if (size > DOWNLOAD_MAX_BYTES) throw new Error(downloadSizeMessage());
      chunks.push(chunk);
    }
    self.postMessage({ blob: new Blob(chunks), baseline: nextBaseline });
  } catch (error) { self.postMessage({ error: error instanceof Error ? error.message : '분석을 계산할 수 없습니다.' }); }
};
