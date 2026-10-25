import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { AnalysisEvidenceDetails } from '@/components/simulation/evidence/AnalysisEvidenceDetails';
import type { AnalysisEvidenceSource } from '@/lib/api/analysisEvidence';
import type { ResearchMetrics } from '@/lib/api/researchMetrics';
import fixture from './fixtures/research-metrics.json';

afterEach(cleanup);
function source(metrics: unknown = fixture.available): AnalysisEvidenceSource {
  return { simulationId: 'simulation-a', jobId: 'job-a', resultId: 'result-a', fieldName: 'pfrac_LIQUID:L', outputTimestep: 10,
    arrayAssociation: 'point', component: 'scalar', contentVersion: 'a'.repeat(64), sourceBytesSha256: 'b'.repeat(64),
    physicalTime: 0.25, physicalTimeUnit: 's', fieldUnit: null, coordinateUnit: 'um', semanticAuthority: 'declared_only',
    scope: 'whole_domain', bounds: [0, 6.2, 0, 0, 0, 6.2], dimension: 2,
    statistics: { minimum: 0, maximum: 1, mean: 0.75, spatialMean: null },
    coverage: { expectedCount: 1024, selectedCount: 1024, validCount: 1024, nonfiniteCount: 0, hiddenCount: 0, duplicateCount: 0, ghostCountsScope: 'whole_grid' },
    files: [], guideVersion: 'fixture-guide', admittedClaims: [], claimEvidence: {}, restrictedClaims: [], limitations: [], qualifiers: [],
    researchMetrics: metrics as ResearchMetrics };
}

it('renders the same lattice basis, phase zero and immutable input/TDB sources inside chat evidence', () => {
  render(<AnalysisEvidenceDetails source={source()} tab="source" historical={false} />);
  const section = screen.getByRole('region', { name: '선택 출력 연구 지표' });
  expect(within(section).getByRole('row', { name: /AL13FE4/ }).textContent).toContain('임계값 초과 없음');
  expect(within(section).getByText(fixture.available.source.input_sha256)).toBeTruthy();
  expect(within(section).getByText(fixture.available.source.tdb_sha256)).toBeTruthy();
  expect(within(section).getByText(/평형 몰분율·질량분율·셀 체적분율과 구분/)).toBeTruthy();
});

it('uses the supplied maximum-based observation instead of reclassifying a small mean', () => {
  const metrics = structuredClone(fixture.available);
  metrics.phase_fractions[1].value = 1e-8;
  metrics.phase_fractions[1].maximum = 1e-5;
  metrics.phase_fractions[1].above_threshold_count = 1;
  metrics.phase_fractions[1].observed = true;
  render(<AnalysisEvidenceDetails source={source(metrics)} tab="source" historical={false} />);
  expect(screen.getByRole('row', { name: /FCC_A1/ }).textContent).toContain('관측됨');
});

it.each([undefined, null])('keeps legacy optional metrics %s separate from a physical zero', metrics => {
  const original = source(); original.researchMetrics = metrics;
  render(<AnalysisEvidenceDetails source={original} tab="source" historical={false} />);
  expect(screen.queryByRole('region', { name: '선택 출력 연구 지표' })).toBeNull();
  expect(screen.getByText(/이 기록에는 연구 지표가 연결되어 있지 않습니다/)).toBeTruthy();
  expect(screen.getByText('0.75')).toBeTruthy();
});

it('preserves the generic source when a historical metric belongs to another output', () => {
  const metrics = structuredClone(fixture.available); metrics.target.output_timestep = 20;
  render(<AnalysisEvidenceDetails source={source(metrics)} tab="source" historical />);
  expect(screen.queryByRole('region', { name: '선택 출력 연구 지표' })).toBeNull();
  expect(screen.getByText(/작성 당시 파일 목록/)).toBeTruthy();
});
