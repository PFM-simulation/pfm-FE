import type { ResultFieldTimestepContentResponse } from '@/lib/api/results';
import type { ResultRenderedFrame } from '@/lib/api/resultAnalysis';
import type { VtkRectilinearPointCloud } from './vtkRectilinearPointCloud';

/** Bind metadata to the completed render, never to a pending slider selection. */
export function captureResultRenderedFrame(
  resultId: string,
  fieldName: string,
  content: ResultFieldTimestepContentResponse | null,
  model: VtkRectilinearPointCloud,
): ResultRenderedFrame | null {
  if (
    !content
    || content.field !== fieldName
    || model.scalarName !== fieldName
    || !Number.isSafeInteger(content.timestep)
    || content.timestep < 0
    || !/^[0-9a-f]{64}$/.test(content.content_version ?? '')
    || (content.physical_time !== null && (!Number.isFinite(content.physical_time) || content.physical_time < 0))
  ) return null;

  return {
    resultId,
    fieldName,
    arrayAssociation: model.dataMode,
    // The current renderer explicitly displays the first array component, even for vectors.
    component: 0,
    outputTimestep: content.timestep,
    contentVersion: content.content_version!,
    physicalTime: content.physical_time,
    sourceKind: 'original',
  };
}
