import type { ResultFieldTimestepContentResponse } from '@/lib/api/results';
import type { ResultRenderedFrame } from '@/lib/api/resultAnalysis';
import type { VtkRectilinearPointCloud } from './vtkRectilinearPointCloud';
import type { InterfaceOverlaySpec } from './vtkInterfaceOverlay';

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

/** A screenshot may show two original fields, but must not claim the mask is an original result frame. */
export function captureInterfacePngFrame(
  resultId: string,
  selectionFieldName: string,
  content: ResultFieldTimestepContentResponse | null,
  model: VtkRectilinearPointCloud,
  overlay: InterfaceOverlaySpec,
  maskContent: ResultFieldTimestepContentResponse | null,
): { selectionFieldName: string; base: ResultRenderedFrame; maskContentVersion: string; threshold: number } | null {
  const base = captureResultRenderedFrame(resultId, overlay.baseField, content, model);
  if (!base || !model.interfaceOverlay || model.interfaceOverlay.baseField !== overlay.baseField
    || model.interfaceOverlay.interfaceField !== overlay.interfaceField
    || model.interfaceOverlay.threshold !== overlay.threshold
    || !maskContent || maskContent.field !== overlay.interfaceField
    || maskContent.timestep !== base.outputTimestep
    || maskContent.physical_time !== base.physicalTime
    || !/^[0-9a-f]{64}$/.test(maskContent.content_version ?? '')) return null;
  return { selectionFieldName, base, maskContentVersion: maskContent.content_version!, threshold: overlay.threshold };
}
