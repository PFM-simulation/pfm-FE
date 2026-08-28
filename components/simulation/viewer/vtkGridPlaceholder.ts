export interface VtkGridParameterValue {
  inputName: string;
  value: string | null;
}

export interface VtkGridConfiguration {
  dimensions: [number, number, number];
  spacing: [number, number, number];
}

export interface VtkGridLineData {
  points: Float32Array;
  lines: Uint32Array;
}

export type VtkGridAxis = 0 | 1 | 2;
export type VtkGridViewPlane = 'xy' | 'xz' | 'yz';

export interface VtkGridViewAxes {
  horizontalAxis: VtkGridAxis;
  verticalAxis: VtkGridAxis;
  normalAxis: VtkGridAxis;
}

const MAX_GRID_LINES_PER_AXIS = 48;
const DIMENSION_INPUT_NAMES = [
  ['IMORI', 'IM'],
  ['JMORI', 'JM'],
  ['KMORI', 'KM'],
] as const;
const SPACING_INPUT_NAMES = [['DXL'], ['DYL'], ['DZL']] as const;

function parseFortranNumber(value: string | null | undefined): number | null {
  const normalized = value
    ?.split('!', 1)[0]
    .trim()
    .replace(/[dD]([+-]?\d+)$/, 'e$1');
  if (!normalized) return null;

  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

function findParameterValue(
  valuesByInputName: ReadonlyMap<string, string | null>,
  aliases: readonly string[],
): string | null | undefined {
  for (const alias of aliases) {
    if (valuesByInputName.has(alias)) return valuesByInputName.get(alias);
  }
  return undefined;
}

function parseDimension(value: string | null | undefined, fallback?: number): number | null {
  if (value === undefined || value === null || value.trim() === '') return fallback ?? null;
  const parsed = parseFortranNumber(value);
  if (parsed === null || !Number.isInteger(parsed) || parsed < 1 || parsed > 1_000_000_000) {
    return null;
  }
  return parsed;
}

function parseSpacing(value: string | null | undefined): number | null {
  if (value === undefined || value === null || value.trim() === '') return 1;
  const parsed = parseFortranNumber(value);
  return parsed !== null && parsed > 0 ? parsed : null;
}

/**
 * Reads the canonical Lab grid parameters used by AA_PFM_input.txt. IM/JM/KM
 * aliases are accepted for older dictionaries; a missing Y dimension remains
 * compatible with the two-dimensional XZ simulations by falling back to 1.
 */
export function readVtkGridConfiguration(
  parameters: readonly VtkGridParameterValue[],
): VtkGridConfiguration | null {
  const valuesByInputName = new Map<string, string | null>();
  parameters.forEach(parameter => {
    const inputName = parameter.inputName.trim().toUpperCase();
    if (inputName && !valuesByInputName.has(inputName)) {
      valuesByInputName.set(inputName, parameter.value);
    }
  });

  const dimensions = DIMENSION_INPUT_NAMES.map((aliases, axis) => parseDimension(
    findParameterValue(valuesByInputName, aliases),
    axis === 1 ? 1 : undefined,
  ));
  const spacing = SPACING_INPUT_NAMES.map(aliases => parseSpacing(
    findParameterValue(valuesByInputName, aliases),
  ));
  if (dimensions.some(value => value === null) || spacing.some(value => value === null)) {
    return null;
  }

  const typedDimensions = dimensions as [number, number, number];
  const typedSpacing = spacing as [number, number, number];
  const extents = typedDimensions.map((dimension, axis) => (
    (dimension - 1) * typedSpacing[axis]
  ));
  if (extents.some(extent => !Number.isFinite(extent) || Math.abs(extent) > 3.4e38)) {
    return null;
  }

  return {
    dimensions: typedDimensions,
    spacing: typedSpacing,
  };
}

function sampleAxisCoordinates(
  pointCount: number,
  spacing: number,
  maxSamples = MAX_GRID_LINES_PER_AXIS,
): number[] {
  if (pointCount <= 1) return [0];

  const sampleCount = Math.min(pointCount, maxSamples);
  const lastIndex = pointCount - 1;
  const coordinates = new Set<number>();
  for (let sampleIndex = 0; sampleIndex < sampleCount; sampleIndex += 1) {
    const gridIndex = Math.round((sampleIndex * lastIndex) / (sampleCount - 1));
    coordinates.add(gridIndex * spacing);
  }
  return [...coordinates];
}

const VIEW_PLANE_AXES: Record<VtkGridViewPlane, VtkGridViewAxes> = {
  xy: { horizontalAxis: 0, verticalAxis: 1, normalAxis: 2 },
  xz: { horizontalAxis: 0, verticalAxis: 2, normalAxis: 1 },
  yz: { horizontalAxis: 1, verticalAxis: 2, normalAxis: 0 },
};

/**
 * Selects the two-dimensional plane with the largest physical extents. The
 * thinnest axis becomes the camera normal; ties preserve the canonical XZ view.
 */
export function resolveVtkGridViewPlane(grid: VtkGridConfiguration): VtkGridViewPlane {
  const extents = grid.dimensions.map((dimension, axis) => (
    (dimension - 1) * grid.spacing[axis]
  ));
  const normalAxisPreference: VtkGridAxis[] = [1, 2, 0];
  const normalAxis = normalAxisPreference.reduce<VtkGridAxis>((selectedAxis, axis) => (
    extents[axis] < extents[selectedAxis] ? axis : selectedAxis
  ), normalAxisPreference[0]);

  if (normalAxis === 0) return 'yz';
  if (normalAxis === 2) return 'xy';
  return 'xz';
}

export function getVtkGridViewAxes(viewPlane: VtkGridViewPlane): VtkGridViewAxes {
  return VIEW_PLANE_AXES[viewPlane];
}

/**
 * Builds an empty wire grid with the configured physical extents. Large grids
 * are uniformly sampled for preview performance while retaining every outer
 * boundary; no timestep scalar or geometry content is added.
 */
export function buildVtkGridLineData(grid: VtkGridConfiguration): VtkGridLineData {
  const axes = grid.dimensions.map((dimension, axis) => (
    sampleAxisCoordinates(dimension, grid.spacing[axis])
  )) as [number[], number[], number[]];
  const extents = grid.dimensions.map((dimension, axis) => (
    (dimension - 1) * grid.spacing[axis]
  )) as [number, number, number];
  const pointValues: number[] = [];
  const lineValues: number[] = [];

  const appendLine = (
    start: [number, number, number],
    end: [number, number, number],
  ) => {
    const startPointId = pointValues.length / 3;
    pointValues.push(...start, ...end);
    lineValues.push(2, startPointId, startPointId + 1);
  };

  const viewPlane = resolveVtkGridViewPlane(grid);
  const { horizontalAxis, verticalAxis } = getVtkGridViewAxes(viewPlane);
  const horizontalCoordinates = axes[horizontalAxis];
  const verticalCoordinates = axes[verticalAxis];
  const horizontalExtent = extents[horizontalAxis];
  const verticalExtent = extents[verticalAxis];
  const createPlanePoint = (
    horizontalCoordinate: number,
    verticalCoordinate: number,
  ): [number, number, number] => {
    const point: [number, number, number] = [0, 0, 0];
    point[horizontalAxis] = horizontalCoordinate;
    point[verticalAxis] = verticalCoordinate;
    return point;
  };

  horizontalCoordinates.forEach(horizontalCoordinate => appendLine(
    createPlanePoint(horizontalCoordinate, 0),
    createPlanePoint(horizontalCoordinate, verticalExtent),
  ));
  verticalCoordinates.forEach(verticalCoordinate => appendLine(
    createPlanePoint(0, verticalCoordinate),
    createPlanePoint(horizontalExtent, verticalCoordinate),
  ));

  return {
    points: new Float32Array(pointValues),
    lines: new Uint32Array(lineValues),
  };
}
