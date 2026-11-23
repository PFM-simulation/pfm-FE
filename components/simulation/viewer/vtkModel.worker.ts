import { buildRectilinearPointCloud } from './vtkRectilinearPointCloud';
import type { ResultFieldTimestepContentResponse } from '@/lib/api/results';

self.onmessage = (event: MessageEvent<{ data: ResultFieldTimestepContentResponse; maxPoints: number }>) => {
  try {
    const model = buildRectilinearPointCloud(event.data.data, event.data.maxPoints);
    const buffers = new Set<ArrayBuffer>();
    for (const array of [model.points, model.scalars, model.gridIndices, model.surfaceCells,
      ...model.scalarArrays.map(array => array.values)]) {
      if (array) buffers.add(array.buffer as ArrayBuffer);
    }
    self.postMessage({ model }, { transfer: [...buffers] });
  } catch (cause) {
    self.postMessage({ error: cause instanceof Error ? cause.message : 'VTK 모델을 준비하지 못했습니다.' });
  }
};
