import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { parseResearchMetrics, parseResearchMetricComparison } from '@/lib/api/researchMetrics';
import { ResearchMetricsDetails } from '@/components/simulation/evidence/ResearchMetricsDetails';
import { ResearchComparisonMetrics } from '@/components/simulation/comparison/ResearchComparisonMetrics';
import weighted from './fixtures/researchMetricsRegistryMean.json';
import occupancy from './fixtures/researchMetricsRegistryOccupancy.json';
import legacy from './fixtures/research-metrics.json';

afterEach(cleanup);

it('retains legacy weighted evidence and accepts separately bound weighted and occupancy contracts', () => {
  expect(parseResearchMetrics(legacy.available)).not.toBeNull();
  expect(parseResearchMetrics(weighted)?.basis).toBe('solver_lattice_phase_fraction');
  expect(parseResearchMetrics(occupancy)?.basis).toBe('dominant_phase_label_occupancy');
  expect(parseResearchMetrics({ ...occupancy, source: { ...occupancy.source, registry_sha256: null } })).not.toBeNull();
});

it.each([
  { source: { ...occupancy.source, quantitative_review_sha256: 'bad' } },
  { source: { ...occupancy.source, time_basis: 'filename_number' } },
  { data_sources: [...occupancy.data_sources, occupancy.data_sources[0]] },
  { data_sources: [{ ...occupancy.data_sources[0], field_name: 'rP2' }] },
  { phase_fractions: occupancy.phase_fractions.map(phase => ({ ...phase, field_name: 'rP2' })) },
])('rejects incomplete authority or mask substitution %j', change => {
  expect(parseResearchMetrics({ ...occupancy, ...change })).toBeNull();
});

it('requires registry proof for new weighted means and does not reinterpret occupancy as weighted', () => {
  expect(parseResearchMetrics({ ...weighted, source: { ...weighted.source, registry_sha256: null } })).toBeNull();
  expect(parseResearchMetrics({ ...occupancy, basis: 'solver_lattice_phase_fraction' })).toBeNull();
});

it('labels dominant-phase occupancy and shows original basis without phase-field-mean claims', () => {
  render(<ResearchMetricsDetails label="선택 출력" metrics={parseResearchMetrics(occupancy)!} />);
  expect(screen.getByRole('heading', { name: '선택 출력 · 우세 상 격자 점유율' })).toBeTruthy();
  expect(screen.getByRole('columnheader', { name: '점유율' })).toBeTruthy();
  expect(screen.queryByRole('columnheader', { name: '격자 평균' })).toBeNull();
  expect(screen.getByText(/iPH1에서 해당 상이 우세한 격자 위치 수/)).toBeTruthy();
  expect(screen.getByText(/rP2 표시 마스크로 계산하지 않습니다/)).toBeTruthy();
  expect(within(screen.getByRole('row', { name: /AL13FE4/ })).getByText('0', { exact: true })).toBeTruthy();
  expect(screen.getByText(occupancy.source.quantitative_review_sha256)).toBeTruthy();
});

it('does not display a numeric difference across unlike measurement bases', () => {
  const comparison = { status: 'available', reasons: [], mode: 'temporal_pair', elapsed_seconds: 1,
    delta: [{ phase_name: 'FCC_A1', before: 0.1, after: 0.2, change: 0.1 }] };
  expect(parseResearchMetricComparison({ before: occupancy, after: weighted, comparison })).toBeNull();
  const accepted = parseResearchMetricComparison({ before: occupancy, after: occupancy, comparison });
  expect(accepted).not.toBeNull();
  render(<ResearchComparisonMetrics metrics={accepted} />);
  expect(screen.getByRole('region', { name: '상별 우세 상 점유율 차이' })).toBeTruthy();
  expect(screen.queryByRole('region', { name: '상별 격자 평균 차이' })).toBeNull();
});
