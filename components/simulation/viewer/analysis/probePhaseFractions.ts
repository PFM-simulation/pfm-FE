import type { VtkRectilinearPointCloud } from '../vtkRectilinearPointCloud';

/** A verified output-to-phase mapping; neither field names nor ranges imply this contract. */
export interface ProbePhaseDefinition {
  phaseId: string;
  phaseName: string;
  fieldName: string;
  arrayName: string;
}

export type ProbePhaseSource = {
  definition: ProbePhaseDefinition;
} & (
  | { status: 'ready'; model: VtkRectilinearPointCloud }
  | { status: 'loading' | 'error' | 'unavailable' }
);

export type ProbePhaseValueStatus = ProbePhaseSource['status'] | 'missing-array' | 'incompatible-grid' | 'invalid-value';

export interface ProbePhaseFraction extends ProbePhaseDefinition {
  value: number | null;
  status: ProbePhaseValueStatus;
}

/** Match the selected tuple by grid identity and position, including reordered VTR pieces. */
function findMatchingPoint(
  selectedModel: VtkRectilinearPointCloud,
  pointId: number,
  sourceModel: VtkRectilinearPointCloud,
): number | null {
  if (selectedModel.dataMode !== sourceModel.dataMode) return null;
  if (selectedModel === sourceModel) return pointId;

  for (let candidate = 0; candidate < sourceModel.pointCount; candidate += 1) {
    const matches = [0, 1, 2].every(axis => (
      selectedModel.gridIndices[pointId * 3 + axis] === sourceModel.gridIndices[candidate * 3 + axis]
      && selectedModel.points[pointId * 3 + axis] === sourceModel.points[candidate * 3 + axis]
    ));
    if (matches) return candidate;
  }

  return null;
}

/** Read local fractions without averaging, clamping, normalization or phase inference. */
export function computeProbePhaseFractions(
  model: VtkRectilinearPointCloud,
  pointId: number,
  sources: readonly ProbePhaseSource[],
): ProbePhaseFraction[] {
  return sources.map(source => {
    const result: ProbePhaseFraction = { ...source.definition, status: source.status, value: null };
    if (source.status !== 'ready') return result;

    const array = source.model.scalarArrays.find(candidate => candidate.name === source.definition.arrayName);
    if (!array) return { ...result, status: 'missing-array' };
    if (array.values.length !== source.model.pointCount || !Number.isInteger(pointId) || pointId < 0 || pointId >= model.pointCount) {
      return { ...result, status: 'incompatible-grid' };
    }

    const matchingPoint = findMatchingPoint(model, pointId, source.model);
    if (matchingPoint === null) return { ...result, status: 'incompatible-grid' };
    const value = array.values[matchingPoint];
    if (!Number.isFinite(value)) return { ...result, status: 'invalid-value' };

    // Preserve finite solver overshoot for inspection instead of silently changing the physics.
    return { ...result, value, status: value < 0 || value > 1 ? 'invalid-value' : 'ready' };
  });
}
