import type { AnalysisEvidenceSource } from './analysisEvidence';

export type ResultQualityRecommendation = 'inspect_solver_and_export_diagnostics' | 'review_complete_original_support' | 'establish_model_specific_validation';

/** API display contract: a bounded frame check, never a physical-validity verdict. */
export interface ResultQualityAssessment {
  schemaVersion: 'pfm.result_quality_assessment_display.v1';
  scope: 'selected_frame_numerical_checks';
  numericalStatus: 'success' | 'failure' | 'abstain';
  finiteSampleStatus: 'success' | 'failure';
  domainSupportStatus: 'success' | 'abstain';
  physicalStatus: 'abstain';
  recommendationIds: ResultQualityRecommendation[];
}

export interface ResultQualityEvidence {
  schemaVersion: 'pfm.result_quality_display.v1';
  verdict: 'descriptive_only'; causalAttribution: 'not_established';
  validCount: number; selectedCount: number; nonfiniteCount: number; hiddenCount: number; completeSupport: boolean;
  bandStatus: 'available' | 'unavailable' | 'not_applicable';
  semanticAuthority: 'categorical' | 'declared_phase_fraction' | 'numerical_range_only';
  lowerThreshold: 0.1; upperThreshold: 0.9; bandInterval: 'open'; bandPolicy: 'diagnostic_not_defect_threshold';
  sampleCount: number | null; sampleFraction: number | null; spatialFraction: number | null;
  measureKind: 'length' | 'area' | 'volume'; interfaceStatus: 'measured' | 'unavailable' | 'not_applicable';
  measurement: 'apparent_axis_aligned_threshold_intercept_width'; coordinateUnit: string | null;
  axisIntercepts: Array<{ axis: 'x' | 'y' | 'z'; completeCount: number; boundaryCensoredCount: number; sameSideExcursionCount: number; minimum: number | null; median: number | null; maximum: number | null }>;
  limitations: string[];
  assessment?: ResultQualityAssessment;
}

/** Match the optional API assessment to already validated parent coverage; keep legacy observations on failure. */
function withValidatedAssessment(quality: ResultQualityEvidence): ResultQualityEvidence {
  const assessment: unknown = quality.assessment;
  if (assessment === undefined) return quality;
  const observations = { ...quality };
  delete observations.assessment;
  if (!assessment || typeof assessment !== 'object' || Array.isArray(assessment)) return observations;

  const value = assessment as Record<string, unknown>;
  const fields = ['schemaVersion', 'scope', 'numericalStatus', 'finiteSampleStatus', 'domainSupportStatus', 'physicalStatus', 'recommendationIds'];
  if (Object.keys(value).length !== fields.length || Object.keys(value).some(key => !fields.includes(key))) return observations;
  const recommendations: ResultQualityRecommendation[] = [];
  if (quality.nonfiniteCount > 0) recommendations.push('inspect_solver_and_export_diagnostics');
  if (!quality.completeSupport) recommendations.push('review_complete_original_support');
  recommendations.push('establish_model_specific_validation');

  if (value.schemaVersion !== 'pfm.result_quality_assessment_display.v1' || value.scope !== 'selected_frame_numerical_checks'
    || value.numericalStatus !== (quality.nonfiniteCount > 0 ? 'failure' : quality.completeSupport ? 'success' : 'abstain')
    || value.finiteSampleStatus !== (quality.nonfiniteCount > 0 ? 'failure' : 'success')
    || value.domainSupportStatus !== (quality.completeSupport ? 'success' : 'abstain') || value.physicalStatus !== 'abstain'
    || !Array.isArray(value.recommendationIds) || value.recommendationIds.length !== recommendations.length
    || value.recommendationIds.some((id, index) => id !== recommendations[index])) return observations;
  return quality;
}

/** Optional observations must agree with the parent source; malformed extras never hide the original evidence. */
export function qualityForSource(source: AnalysisEvidenceSource): ResultQualityEvidence | null {
  const q = source.quality;
  const count = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 && n <= 1_200_000;
  const fraction = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1;
  if (!q || q.schemaVersion !== 'pfm.result_quality_display.v1' || q.verdict !== 'descriptive_only'
    || q.causalAttribution !== 'not_established' || q.measurement !== 'apparent_axis_aligned_threshold_intercept_width'
    || q.lowerThreshold !== 0.1 || q.upperThreshold !== 0.9 || q.bandInterval !== 'open' || q.bandPolicy !== 'diagnostic_not_defect_threshold'
    || !['available', 'unavailable', 'not_applicable'].includes(q.bandStatus)
    || !['measured', 'unavailable', 'not_applicable'].includes(q.interfaceStatus)
    || !['categorical', 'declared_phase_fraction', 'numerical_range_only'].includes(q.semanticAuthority)
    || ![q.validCount, q.selectedCount, q.nonfiniteCount, q.hiddenCount].every(count) || q.validCount < 1
    || typeof q.completeSupport !== 'boolean' || q.coordinateUnit !== source.coordinateUnit
    || q.validCount !== source.coverage.validCount || q.selectedCount !== source.coverage.selectedCount
    || q.nonfiniteCount !== source.coverage.nonfiniteCount || q.hiddenCount !== source.coverage.hiddenCount
    || q.validCount + q.nonfiniteCount !== q.selectedCount
    || q.completeSupport !== (source.scope === 'whole_domain' && source.coverage.validCount === source.coverage.expectedCount && source.coverage.hiddenCount === 0 && source.coverage.nonfiniteCount === 0)
    || q.measureKind !== ['length', 'area', 'volume'][source.dimension - 1]
    || !Array.isArray(q.axisIntercepts) || q.axisIntercepts.length > 3
    || !Array.isArray(q.limitations) || q.limitations.length > 32 || q.limitations.some(s => typeof s !== 'string' || s.length > 128)) return null;
  if (q.bandStatus === 'available') {
    if (q.semanticAuthority === 'categorical' || source.statistics.minimum === null || source.statistics.maximum === null
      || !Number.isFinite(source.statistics.minimum) || !Number.isFinite(source.statistics.maximum)
      || source.statistics.minimum < 0 || source.statistics.maximum > 1 || !count(q.sampleCount) || q.sampleCount > q.validCount
      || !fraction(q.sampleFraction) || Math.abs(q.sampleFraction - q.sampleCount / q.validCount) > 1e-12
      || (q.spatialFraction !== null && !fraction(q.spatialFraction))
      || (source.arrayAssociation === 'point' && q.spatialFraction !== null)) return null;
  } else if ([q.sampleCount, q.sampleFraction, q.spatialFraction].some(n => n !== null)) return null;
  if (q.interfaceStatus !== 'measured') return q.axisIntercepts.length ? null : withValidatedAssessment(q);
  if (q.bandStatus !== 'available' || !q.completeSupport || source.component !== 'scalar' || q.semanticAuthority !== 'declared_phase_fraction' || source.arrayAssociation !== 'point'
    || source.scope !== 'whole_domain' || !q.axisIntercepts.length
    || !['AXIS_INTERCEPT_NOT_INTRINSIC_NORMAL_WIDTH', 'DIAGNOSTIC_THRESHOLDS_NOT_PHYSICAL_VALIDATION', 'NOT_EQUIVALENT_TO_WIDTHINT'].every(code => q.limitations.includes(code))
    || (!q.coordinateUnit && !q.limitations.includes('COORDINATE_UNIT_UNKNOWN'))) return null;
  const axes = new Set<string>();
  for (const a of q.axisIntercepts) {
    if (!a || typeof a !== 'object') return null;
    const i = ['x', 'y', 'z'].indexOf(a.axis);
    if (i < 0 || !Number.isFinite(source.bounds[i * 2 + 1] - source.bounds[i * 2]) || axes.has(a.axis) || ![a.completeCount, a.boundaryCensoredCount, a.sameSideExcursionCount].every(count)) return null;
    axes.add(a.axis);
    const widths = [a.minimum, a.median, a.maximum];
    if (!a.completeCount) { if (widths.some(n => n !== null)) return null; continue; }
    if (widths.some(n => typeof n !== 'number' || !Number.isFinite(n) || n <= 0)
      || a.minimum! > a.median! || a.median! > a.maximum! || a.maximum! > source.bounds[i * 2 + 1] - source.bounds[i * 2]) return null;
  }
  const active = ['x', 'y', 'z'].filter((_, i) => source.bounds[i * 2] < source.bounds[i * 2 + 1]);
  if (active.length !== axes.size || active.some(axis => !axes.has(axis))) return null;
  return withValidatedAssessment(q);
}
