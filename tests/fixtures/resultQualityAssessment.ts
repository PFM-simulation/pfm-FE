import type { AnalysisEvidenceSource } from '@/lib/api/analysisEvidence';

/** Independent five-point fixture: [0, .25, .5, .75, 1], no physical phase claim. */
export function qualityAssessmentSource(): AnalysisEvidenceSource {
  return {
    simulationId: 'simulation', jobId: 'job', resultId: 'result', fieldName: 'phi', outputTimestep: 0,
    arrayAssociation: 'point', component: 'scalar', contentVersion: 'a'.repeat(64), sourceBytesSha256: 'b'.repeat(64),
    physicalTime: null, physicalTimeUnit: null, fieldUnit: null, coordinateUnit: null, semanticAuthority: 'declared_only',
    scope: 'whole_domain', bounds: [0, 4, 0, 0, 0, 0], dimension: 1,
    statistics: { minimum: 0, maximum: 1, mean: .5, spatialMean: null },
    coverage: { expectedCount: 5, selectedCount: 5, validCount: 5, nonfiniteCount: 0, hiddenCount: 0, duplicateCount: 0, ghostCountsScope: 'whole_grid' },
    files: [], guideVersion: null, admittedClaims: [], claimEvidence: {}, restrictedClaims: [], limitations: [], qualifiers: [],
    quality: {
      schemaVersion: 'pfm.result_quality_display.v1', verdict: 'descriptive_only', causalAttribution: 'not_established',
      validCount: 5, selectedCount: 5, nonfiniteCount: 0, hiddenCount: 0, completeSupport: true,
      bandStatus: 'available', semanticAuthority: 'numerical_range_only', lowerThreshold: .1, upperThreshold: .9,
      bandInterval: 'open', bandPolicy: 'diagnostic_not_defect_threshold', sampleCount: 3, sampleFraction: .6,
      spatialFraction: null, measureKind: 'length', interfaceStatus: 'not_applicable',
      measurement: 'apparent_axis_aligned_threshold_intercept_width', coordinateUnit: null, axisIntercepts: [],
      limitations: ['DIAGNOSTIC_THRESHOLDS_NOT_PHYSICAL_VALIDATION', 'COORDINATE_UNIT_UNKNOWN'],
    },
  };
}

/** Contract literals authored independently of the parser and status derivation. */
export const completeAssessment = {
  schemaVersion: 'pfm.result_quality_assessment_display.v1', scope: 'selected_frame_numerical_checks',
  numericalStatus: 'success', finiteSampleStatus: 'success', domainSupportStatus: 'success',
  physicalStatus: 'abstain', recommendationIds: ['establish_model_specific_validation'],
} as const;

export const incompleteAssessment = {
  ...completeAssessment, numericalStatus: 'abstain', domainSupportStatus: 'abstain',
  recommendationIds: ['review_complete_original_support', 'establish_model_specific_validation'],
} as const;

export const nonfiniteAssessment = {
  ...completeAssessment, numericalStatus: 'failure', finiteSampleStatus: 'failure', domainSupportStatus: 'abstain',
  recommendationIds: ['inspect_solver_and_export_diagnostics', 'review_complete_original_support', 'establish_model_specific_validation'],
} as const;

/** Intentionally accept unknown payloads to test the JSON boundary, not TypeScript casts. */
export function attachAssessment(source: AnalysisEvidenceSource, assessment: unknown): AnalysisEvidenceSource {
  Object.assign(source.quality!, { assessment });
  return source;
}
