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

it('does not describe MPI or phase detection as verified when phase binding is unavailable', () => {
  const metrics = { ...structuredClone(fixture.unavailable), reasons: ['PHASE_BINDING_UNAVAILABLE'] };
  render(<AnalysisEvidenceDetails source={source(metrics)} tab="source" historical={false} />);
  const section = screen.getByRole('region', { name: '선택 출력 연구 지표' });
  expect(within(section).getByText('상 이름과 출력 배열의 대응 확인이 필요합니다.')).toBeTruthy();
  expect(within(section).queryByText(/검증 범위는/)).toBeNull();
  expect(within(section).queryByText(/관측 여부는 이 출력의 임계값 기준/)).toBeNull();
  expect(within(section).queryByRole('table')).toBeNull();
  expect(screen.getByText('0.75')).toBeTruthy();
});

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

it.each(['scalar', 0] as const)('separates a bound verified phase measurement from unchanged generic metadata limits for component %s', component => {
  const original = source(); original.component = component;
  const preserved = structuredClone(original);
  render(<AnalysisEvidenceDetails source={original} tab="source" historical={false} />);
  expect(screen.getByRole('heading', { name: '일반 원본 배열 통계' })).toBeTruthy();
  expect(screen.getByText(/위 상별 연구 지표는 검토된 솔버 정의와 같은 출력의 전체 상 배열/)).toBeTruthy();
  expect(screen.queryByText(/출력 변수의 물리 의미가 검증된 상태는 아닙니다/)).toBeNull();
  expect(screen.getByText(/원본 값 · 물리 단위 확인 필요/)).toBeTruthy();
  expect(original).toEqual(preserved);
});

it.each(['unknown', 'unavailable', 'field', 'version', 'bytes', 'association', 'component', 'component_one', 'roi', 'output'])('keeps generic interpretation limits for an unrelated or unverified %s source', mismatch => {
  const original = source(structuredClone(fixture.available));
  if (mismatch === 'unknown') original.researchMetrics = null;
  if (mismatch === 'unavailable') original.researchMetrics = fixture.unavailable as unknown as ResearchMetrics;
  if (mismatch === 'field') original.fieldName = 'temperature';
  if (mismatch === 'version') original.contentVersion = 'f'.repeat(64);
  if (mismatch === 'bytes') original.sourceBytesSha256 = 'f'.repeat(64);
  if (mismatch === 'association') original.arrayAssociation = 'cell';
  if (mismatch === 'component') original.component = 'magnitude';
  if (mismatch === 'component_one') original.component = 1;
  if (mismatch === 'roi') original.scope = 'roi';
  if (mismatch === 'output') original.outputTimestep = 20;
  render(<AnalysisEvidenceDetails source={original} tab="source" historical={false} />);
  expect(screen.queryByRole('heading', { name: '일반 원본 배열 통계' })).toBeNull();
  expect(screen.getByText(/출력 변수의 물리 의미가 검증된 상태는 아닙니다/)).toBeTruthy();
});

it('shortens long phase means while preserving exact numbers and small nonzero values', () => {
  const metrics = structuredClone(fixture.available);
  metrics.phase_fractions[0].value = 0.99044639453125;
  metrics.phase_fractions[1].value = 1.23456789e-12;
  render(<AnalysisEvidenceDetails source={source(metrics)} tab="source" historical={false} />);
  const liquid = screen.getByRole('row', { name: /LIQUID:L/ });
  expect(within(liquid).getByText('0.990446', { exact: true })).toBeTruthy();
  expect(within(liquid).queryByText('0.99044639453125', { exact: true })).toBeNull();
  expect(within(screen.getByRole('row', { name: /FCC_A1/ })).getByText('1.23457e-12')).toBeTruthy();
  expect(within(screen.getByRole('row', { name: /AL13FE4/ })).getByText('0', { exact: true })).toBeTruthy();
  expect(screen.getByText('축약 전 연구 지표 수치')).toBeTruthy();
  expect(screen.getByText(/"value": 0.99044639453125/)).toBeTruthy();
  expect(metrics.phase_fractions[0].value).toBe(0.99044639453125);
});
