import { readLocalVtkFiles } from './localVtkFiles';

self.onmessage = async (event: MessageEvent<File[]>) => {
  try {
    const geometry = await readLocalVtkFiles(event.data);
    const buffers = new Set<ArrayBuffer>();
    for (const item of geometry) {
      for (const array of [item.points, item.polys, item.lines, item.verts, item.cellSourceIds, item.scalars, ...item.fields.map(field => field.values)]) {
        if (array) buffers.add(array.buffer as ArrayBuffer);
      }
    }
    self.postMessage({ geometry }, { transfer: [...buffers] });
  } catch (cause) {
    self.postMessage({ error: cause instanceof Error ? cause.message : '파일의 VTK 형식과 조각 구성을 확인하세요.' });
  }
};
