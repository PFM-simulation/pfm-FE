/** Optional, server-authored research evidence. These values are never calculated in the browser. */
export interface ResearchMetrics {
  schema_version: 'pfm.research_metrics.v1';
  status: 'available' | 'unavailable';
  reasons: string[];
  geometry_fingerprint: string | null;
  basis: 'solver_lattice_phase_fraction' | 'dominant_phase_label_occupancy';
  unit: '1';
  scope: 'whole_domain';
  target: { result_id: string; job_id: string; output_timestep: number; physical_time_seconds: number | null };
  source: {
    profile_id: string; runtime_release_id: string; source_revision: string;
    input_sha256: string; source_hashes: Record<string, string>; tdb_sha256: string;
    quantitative_review_sha256?: string;
    registry_sha256?: string | null;
    time_basis?: 'pvd_absolute_simulation_time';
  } | null;
  denominator: { kind: 'solver_lattice_sites'; count: number; shape: [number, number, number] } | null;
  phase_fractions: {
    phase_index: number; phase_name: string; field_name: string; value: number; maximum: number;
    observed: boolean; above_threshold_count: number;
  }[];
  closure: { minimum: number; maximum: number; max_abs_error: number; tolerance: number } | null;
  observation_threshold: number;
  detection_metric: 'maximum_above_threshold';
  data_sources: { field_name: string; content_version: string; source_bytes_sha256: string; association: 'point' }[];
  limitations: string[];
}

export interface ResearchMetricComparison {
  before: ResearchMetrics;
  after: ResearchMetrics;
  comparison: {
    status: 'available' | 'unavailable'; reasons: string[];
    mode: 'independent_experiments' | 'temporal_pair'; elapsed_seconds: number | null;
    delta: { phase_name: string; before: number; after: number; change: number }[];
  };
}

export interface FieldDistribution {
  edges: number[];
  counts: number[];
  weighting: 'sample_count';
  rightmost_inclusive: boolean;
  requested_bins: number;
}

const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const strings = (value: unknown): value is string[] => Array.isArray(value) && value.every(item => typeof item === 'string');
const hash = (value: unknown) => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const count = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const oneOf = (value: unknown, options: string[]) => typeof value === 'string' && options.includes(value);

/** Invalid optional evidence is omitted while the independently valid original scalar report remains available. */
export function parseResearchMetrics(value: unknown): ResearchMetrics | null {
  if (!record(value) || value.schema_version !== 'pfm.research_metrics.v1'
    || !oneOf(value.status, ['available', 'unavailable']) || !oneOf(value.basis, ['solver_lattice_phase_fraction', 'dominant_phase_label_occupancy'])
    || value.unit !== '1' || value.scope !== 'whole_domain' || !strings(value.reasons) || !strings(value.limitations)
    || !record(value.target) || typeof value.target.result_id !== 'string' || typeof value.target.job_id !== 'string'
    || !count(value.target.output_timestep) || !(value.target.physical_time_seconds === null || finite(value.target.physical_time_seconds))
    || value.detection_metric !== 'maximum_above_threshold' || !finite(value.observation_threshold)
    || !Array.isArray(value.phase_fractions) || !Array.isArray(value.data_sources)) return null;

  if (value.status === 'unavailable') {
    return value.geometry_fingerprint === null && value.source === null && value.denominator === null && value.closure === null
      && value.phase_fractions.length === 0 && value.data_sources.length === 0 ? value as unknown as ResearchMetrics : null;
  }

  const { source, denominator, closure } = value;
  if (!hash(value.geometry_fingerprint) || !record(source) || typeof source.profile_id !== 'string' || typeof source.source_revision !== 'string'
    || !hash(source.runtime_release_id) || !hash(source.input_sha256) || !hash(source.tdb_sha256)
    || !record(source.source_hashes) || !Object.values(source.source_hashes).every(hash)
    || !record(denominator) || denominator.kind !== 'solver_lattice_sites' || !count(denominator.count) || denominator.count === 0
    || !Array.isArray(denominator.shape) || denominator.shape.length !== 3 || !denominator.shape.every(item => count(item) && item > 0)
    || !record(closure) || !['minimum', 'maximum', 'max_abs_error', 'tolerance'].every(key => finite(closure[key]))
    || value.phase_fractions.length === 0 || value.phase_fractions.length > 16
    || !value.phase_fractions.every(phase => record(phase) && count(phase.phase_index) && typeof phase.phase_name === 'string'
      && typeof phase.field_name === 'string' && finite(phase.value) && finite(phase.maximum)
      && typeof phase.observed === 'boolean' && count(phase.above_threshold_count))
    || !value.data_sources.every(item => record(item) && typeof item.field_name === 'string'
      && item.association === 'point' && hash(item.content_version) && hash(item.source_bytes_sha256))) return null;

  const occupancy = value.basis === 'dominant_phase_label_occupancy';
  const reviewedSource = ['quantitative_review_sha256', 'registry_sha256', 'time_basis'].some(key => key in source);
  if ((occupancy || reviewedSource) && (!hash(source.quantitative_review_sha256)
    || source.time_basis !== 'pvd_absolute_simulation_time'
    || !(hash(source.registry_sha256) || occupancy && source.registry_sha256 === null))) return null;
  if (occupancy) {
    if (value.data_sources.length !== 1 || value.data_sources[0].field_name !== 'iPH1'
      || !value.phase_fractions.every(phase => phase.field_name === 'iPH1')) return null;
  } else if (value.data_sources.length !== value.phase_fractions.length) return null;
  return value as unknown as ResearchMetrics;
}

/** Keep metric identity attached to the selected original frame, including restored reports. */
export function researchMetricsForTarget(value: unknown, target: { result_id: string; job_id: string; output_timestep: number }): ResearchMetrics | null {
  const metrics = parseResearchMetrics(value);
  return metrics && metrics.target.result_id === target.result_id && metrics.target.job_id === target.job_id
    && metrics.target.output_timestep === target.output_timestep ? metrics : null;
}

export function parseResearchMetricComparison(value: unknown): ResearchMetricComparison | null {
  if (!record(value) || !record(value.comparison)) return null;
  const before = parseResearchMetrics(value.before), after = parseResearchMetrics(value.after);
  const comparison = value.comparison;
  if (!before || !after || !oneOf(comparison.mode, ['independent_experiments', 'temporal_pair'])
    || !(comparison.elapsed_seconds === null || (finite(comparison.elapsed_seconds) && comparison.elapsed_seconds > 0))
    || !oneOf(comparison.status, ['available', 'unavailable']) || !strings(comparison.reasons)
    || !Array.isArray(comparison.delta) || !comparison.delta.every(item => record(item) && typeof item.phase_name === 'string'
      && finite(item.before) && finite(item.after) && finite(item.change))
    || (comparison.status === 'available' && (before.status !== 'available' || after.status !== 'available' || before.basis !== after.basis))
    || (comparison.status === 'unavailable' && comparison.delta.length !== 0)) return null;
  return { before, after, comparison } as ResearchMetricComparison;
}
