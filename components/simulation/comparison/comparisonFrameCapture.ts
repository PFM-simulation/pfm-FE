import type { ComparisonImageCapture } from '@/lib/api/literatureComparison';
import type { ResultFieldTimestepContentResponse } from '@/lib/api/results';
import type { VtkRectilinearPointCloud } from '../viewer/vtkRectilinearPointCloud';
import { captureResultRenderedFrame } from '../viewer/resultRenderedFrame';

/** Bind a rendered overlay to both original fields rather than assigning the derived display a raw-source identity. */
export function comparisonFrameCapture(
  resultId: string,
  baseField: string | null,
  content: ResultFieldTimestepContentResponse | null,
  model: VtkRectilinearPointCloud | null,
  renderedTimestep: number | null,
  overlayContent: ResultFieldTimestepContentResponse | null,
): ComparisonImageCapture | null {
  if (!model || !content || !baseField || renderedTimestep !== content.timestep) return null;
  const frame = captureResultRenderedFrame(resultId, baseField, content, model);
  if (!frame) return null;

  const capture: ComparisonImageCapture = {
    frame: { resultId, fieldName: baseField, arrayAssociation: frame.arrayAssociation, component: frame.component,
      outputTimestep: frame.outputTimestep, expectedContentVersion: frame.contentVersion, expectedPhysicalTime: frame.physicalTime },
  };
  if (!model.interfaceOverlay) return capture;
  const overlay = model.interfaceOverlay;
  if (!['iP1', 'iPH1'].includes(baseField) || overlay.baseField !== baseField
    || overlay.interfaceField !== 'rP2' || frame.arrayAssociation !== 'point'
    || !overlayContent || overlayContent.field !== 'rP2' || overlayContent.timestep !== frame.outputTimestep
    || overlayContent.physical_time !== frame.physicalTime
    || !/^[a-f0-9]{64}$/.test(overlayContent.content_version ?? '')
    || !Number.isFinite(overlay.threshold) || overlay.threshold < 0 || overlay.threshold > 0.5) return null;

  capture.frame.component = 'scalar';
  capture.overlay = { fieldName: 'rP2', contentVersion: overlayContent.content_version!, threshold: overlay.threshold };
  return capture;
}
