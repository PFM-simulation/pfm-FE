import { apiRequest, type ApiRequestOptions } from '../apiClient';
import { encodePathSegment, withQuery } from './http';
import type { ResultAnalysisRegion, ResultRenderedFrame } from './resultAnalysis';
import type { FieldDistribution, ResearchMetricComparison } from './researchMetrics';

export type ComparisonFrame = Pick<ResultRenderedFrame, 'resultId' | 'fieldName' | 'arrayAssociation' | 'component' | 'outputTimestep'> & {
  expectedContentVersion?: string;
  expectedPhysicalTime?: number | null;
};
export interface ResultComparisonRequest {
  before: ComparisonFrame;
  after: ComparisonFrame;
  timePolicy: 'selected_frames' | 'same_physical_time';
  region: ResultAnalysisRegion;
}
export interface ComparisonExecution {
  resultId: string;
  jobId: string;
  simulationId: string;
  title: string;
  submittedAt: string;
  inputSnapshot: {
    source: 'final_parameter_snapshot' | 'parameter_snapshot' | 'unavailable';
    metadata: Record<string, string | null>;
    parameters: Record<string, string | null>;
    ambiguousInputNames: string[];
  };
}
export interface ComparisonEvidence {
  scientific_context?: { guide_version: string; admitted_claims: string[]; claim_evidence: Record<string, string[]>; restricted_claims: { id: string; reason: string }[] };
  target: {
    result_id: string; job_id: string; content_version: string; output_timestep: number;
    field_name: string; association: 'point' | 'cell'; component: string | number;
    physical_time_seconds: number | null; unit: string | null; coordinate_unit: string | null; semantic: string;
  };
  source_bytes_sha256: string;
  statistics: { minimum: number; maximum: number; mean: number | null; spatial_mean: number | null };
  region: { scope: 'whole_domain' | 'roi'; bounds: number[]; method: string };
  coverage: { expected_count: number; selected_count: number; valid_count: number; nonfinite_count: number; hidden_count: number; valid_measure?: number | null; selected_measure?: number | null };
  histogram?: FieldDistribution | null;
  categories?: Array<{ id: number; count: number; spatial_measure: number | null; spatial_fraction: number | null }>;
  geometry?: { dimension: number; measure_kind: string | null };
  limitations: string[];
}
export interface ResultComparison {
  schemaVersion: 'pfm.result_comparison.v1';
  readOnly: true;
  researchMetrics?: ResearchMetricComparison | null;
  before: ComparisonExecution;
  after: ComparisonExecution;
  inputDifferences: Array<{ group: 'metadata' | 'parameters'; name: string; before: string | null; after: string | null; beforePresent: boolean; afterPresent: boolean }>;
  report: {
    schema_version: 'pfm.experiment_field_comparison.v1';
    before: ComparisonEvidence;
    after: ComparisonEvidence;
    comparison: {
      mode: 'aligned_scalar_delta' | 'side_by_side';
      time_policy: ResultComparisonRequest['timePolicy'];
      checks: Array<{ id: string; status: 'matched' | 'different' | 'unknown' }>;
      restrictions: string[];
    };
    delta: { minimum: number; maximum: number; mean: number } | null;
  };
}
export interface OutputDiscoveryPage<T> { items: T[]; offset: number; limit: number; nextOffset: number | null }
type RequestOptions = Partial<Pick<ApiRequestOptions, 'signal' | 'timeoutMs'>>;

/** Read-only calculation. Both original sources are authorized by the API. */
export function compareExperimentResults(body: ResultComparisonRequest, options: RequestOptions = {}): Promise<ResultComparison> {
  return apiRequest('/api/v1/result-comparisons', { timeoutMs: 240_000, ...options, method: 'POST', body: JSON.stringify(body) });
}

/** Bounded discovery preserves observed labels; output count never generates indices. */
export function discoverComparisonFields(resultId: string, offset: number, signal?: AbortSignal): Promise<OutputDiscoveryPage<string>> {
  return apiRequest(withQuery(`/api/v1/results/${encodePathSegment(resultId)}/output-fields`, { offset, limit: 50 }), { signal, timeoutMs: 60_000 });
}
export function discoverComparisonTimesteps(resultId: string, field: string, offset: number, signal?: AbortSignal): Promise<OutputDiscoveryPage<{ timestep: number; sizeBytes: number }>> {
  return apiRequest(withQuery(`/api/v1/results/${encodePathSegment(resultId)}/fields/${encodePathSegment(field)}/timestep-labels`, { offset, limit: 50 }), { signal, timeoutMs: 60_000 });
}
