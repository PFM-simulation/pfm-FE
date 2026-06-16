export const DEFAULT_VISUALIZATION_COLORMAP = 'coolwarm';
export const DEFAULT_VISUALIZATION_VIEW_ANGLE = 'xz';

export const VISUALIZATION_COLORMAPS = [
  'coolwarm',
  'viridis',
  'plasma',
  'inferno',
  'magma',
  'gray',
  'rainbow',
] as const;

export const VISUALIZATION_VIEW_ANGLES = [
  { value: 'xy', label: 'XY' },
  { value: 'xz', label: 'XZ' },
  { value: 'yz', label: 'YZ' },
] as const;

export function pickDefaultVisualizationField(fields: string[]): string | null {
  return fields.find((field) => field.toLowerCase() === 'phase') || fields[0] || null;
}

export function normalizeTimestep(value: number, totalTimesteps: number | null | undefined): number {
  const integerValue = Number.isFinite(value) ? Math.round(value) : 0;
  if (!totalTimesteps || totalTimesteps <= 0) {
    return Math.max(0, integerValue);
  }
  return Math.min(Math.max(0, integerValue), Math.max(0, totalTimesteps - 1));
}
