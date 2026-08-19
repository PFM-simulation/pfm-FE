export const VTK_PROFILE_DEFAULT_RESOLUTION = 100;
export const VTK_PROFILE_MIN_RESOLUTION = 1;
export const VTK_PROFILE_MAX_RESOLUTION = 500;
export const VTK_PROFILE_RESOLUTION_PRESETS = [32, 100, 250, 500] as const;

export type VtkProfileSamplingPattern =
  | 'sample-uniformly'
  | 'sample-at-cell-boundaries'
  | 'sample-at-segment-centers';

export type VtkProfileSamplingMethod =
  | 'cell-interpolated'
  | 'containing-cell'
  | 'nearest-point';

export interface VtkProfileResolutionValidation {
  value: number | null;
  error: 'required' | 'integer' | 'range' | null;
}

export interface VtkProfileResolutionMetrics {
  sampleCount: number | null;
  intervalCount: number | null;
  segmentLength: number | null;
  targetSpacing: number | null;
  uniqueSupportPointCount: number;
  samplingMethod: VtkProfileSamplingMethod | null;
}

export function validateVtkProfileResolution(
  draft: string,
): VtkProfileResolutionValidation {
  const trimmed = draft.trim();
  if (!trimmed) return { value: null, error: 'required' };

  const parsed = Number(trimmed);
  if (!Number.isInteger(parsed)) return { value: null, error: 'integer' };
  if (parsed < VTK_PROFILE_MIN_RESOLUTION || parsed > VTK_PROFILE_MAX_RESOLUTION) {
    return { value: null, error: 'range' };
  }

  return { value: parsed, error: null };
}

export function getVtkProfileSegmentLength(
  start: [number, number, number] | null,
  end: [number, number, number] | null,
): number | null {
  if (!start || !end) return null;
  return Math.hypot(
    end[0] - start[0],
    end[1] - start[1],
    end[2] - start[2],
  );
}

function summarizeSamplingMethod(
  samples: Array<{ samplingMethod: VtkProfileSamplingMethod }>,
): VtkProfileSamplingMethod | null {
  if (samples.length === 0) return null;
  if (samples.some(sample => sample.samplingMethod === 'nearest-point')) {
    return 'nearest-point';
  }
  if (samples.every(sample => sample.samplingMethod === 'containing-cell')) {
    return 'containing-cell';
  }
  return 'cell-interpolated';
}

export function getVtkProfileResolutionMetrics({
  resolution,
  samplingPattern,
  start,
  end,
  samples,
}: {
  resolution: number;
  samplingPattern: VtkProfileSamplingPattern;
  start: [number, number, number] | null;
  end: [number, number, number] | null;
  samples: Array<{
    supportPointIds: number[];
    samplingMethod: VtkProfileSamplingMethod;
    cellSegmentIndex: number | null;
  }>;
}): VtkProfileResolutionMetrics {
  const segmentLength = getVtkProfileSegmentLength(start, end);
  const uniqueSupportPointCount = new Set(
    samples.flatMap(sample => sample.supportPointIds),
  ).size;
  const isUniform = samplingPattern === 'sample-uniformly';
  const adaptiveSegmentCount = samples.length === 0
    ? null
    : new Set(
      samples
        .map(sample => sample.cellSegmentIndex)
        .filter((index): index is number => index !== null),
    ).size;

  return {
    sampleCount: isUniform ? resolution + 1 : samples.length || null,
    intervalCount: isUniform ? resolution : adaptiveSegmentCount,
    segmentLength,
    targetSpacing: isUniform && segmentLength !== null
      ? segmentLength / resolution
      : null,
    uniqueSupportPointCount,
    samplingMethod: summarizeSamplingMethod(samples),
  };
}
