export interface VtkPlaybackRange {
  startTimestep: number;
  endTimestep: number;
  pivot: number;
}

export type VtkPlaybackRangeError =
  | 'empty-catalog'
  | 'invalid-start'
  | 'invalid-end'
  | 'invalid-pivot'
  | 'start-after-end';

export interface VtkPlaybackSelection {
  timesteps: number[];
  error: VtkPlaybackRangeError | null;
}

export const VTK_PLAYBACK_DEFAULT_TIMESTEPS_PER_SECOND = 2;
export const VTK_PLAYBACK_DEFAULT_SPEED = 1;
export const VTK_PLAYBACK_MIN_SPEED = 0.1;
export const VTK_PLAYBACK_MAX_SPEED = 3;

export function isValidVtkPlaybackSpeed(speed: number): boolean {
  return Number.isFinite(speed) && speed >= VTK_PLAYBACK_MIN_SPEED && speed <= VTK_PLAYBACK_MAX_SPEED;
}

function normalizeTimestepCatalog(timesteps: number[]): number[] {
  return Array.from(new Set(timesteps))
    .filter(timestep => Number.isFinite(timestep))
    .sort((left, right) => left - right);
}

/**
 * Resolves a playback range against the authoritative timestep labels.
 * Pivot is a catalog stride: 1 keeps every label and 2 keeps every second label.
 * The requested end label is always included so playback reaches the chosen boundary.
 */
export function selectVtkPlaybackTimesteps(
  timesteps: number[],
  range: VtkPlaybackRange,
): VtkPlaybackSelection {
  const catalog = normalizeTimestepCatalog(timesteps);
  if (catalog.length === 0) return { timesteps: [], error: 'empty-catalog' };
  if (!catalog.includes(range.startTimestep)) return { timesteps: [], error: 'invalid-start' };
  if (!catalog.includes(range.endTimestep)) return { timesteps: [], error: 'invalid-end' };
  if (!Number.isInteger(range.pivot) || range.pivot < 1) {
    return { timesteps: [], error: 'invalid-pivot' };
  }
  if (range.startTimestep > range.endTimestep) {
    return { timesteps: [], error: 'start-after-end' };
  }

  const rangeTimesteps = catalog.filter(timestep => (
    timestep >= range.startTimestep && timestep <= range.endTimestep
  ));
  const selectedTimesteps = rangeTimesteps.filter((_, index) => index % range.pivot === 0);
  const rangeEnd = rangeTimesteps[rangeTimesteps.length - 1];
  if (rangeEnd !== undefined && selectedTimesteps[selectedTimesteps.length - 1] !== rangeEnd) {
    selectedTimesteps.push(rangeEnd);
  }

  return { timesteps: selectedTimesteps, error: null };
}

/** One-times speed preserves the existing default of two timesteps per second. */
export function getVtkPlaybackFrameDuration(speed: number): number {
  const multiplier = isValidVtkPlaybackSpeed(speed) ? speed : VTK_PLAYBACK_DEFAULT_SPEED;
  return 1000 / (VTK_PLAYBACK_DEFAULT_TIMESTEPS_PER_SECOND * multiplier);
}
