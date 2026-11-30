import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { qualityForSource } from '@/lib/api/resultQuality';
import { ResultQualityDetails } from '@/components/simulation/evidence/ResultQualityDetails';
import { attachAssessment, completeAssessment, incompleteAssessment, nonfiniteAssessment, qualityAssessmentSource } from './fixtures/resultQualityAssessment';

afterEach(cleanup);

describe('optional bounded assessment source binding', () => {
  it('shows only selected-frame numerical success and physical abstention with existing occupancy', () => {
    const source = attachAssessment(qualityAssessmentSource(), completeAssessment);
    render(<ResultQualityDetails source={source} />);
    const assessment = screen.getByRole('region', { name: '선택 프레임 수치 검사' });
    expect(within(assessment).getByText('수치 검사: 통과')).toBeTruthy();
    expect(within(assessment).getByText('물리적 타당성: 판단 보류')).toBeTruthy();
    expect(within(assessment).getByText(/물리적 정답과 수렴은 별도 검증/)).toBeTruthy();
    expect(within(assessment).getAllByRole('listitem')).toHaveLength(1);
    expect(screen.getByText('60% (3개)')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it.each(['roi', 'hidden', 'missing'] as const)('keeps %s finite support as abstention and rejects a false pass', kind => {
    const source = qualityAssessmentSource();
    source.quality!.completeSupport = false;
    if (kind === 'roi') source.scope = 'roi';
    if (kind === 'hidden') source.coverage.hiddenCount = source.quality!.hiddenCount = 1;
    if (kind === 'missing') source.coverage.expectedCount = 6;
    attachAssessment(source, incompleteAssessment);
    render(<ResultQualityDetails source={source} />);
    expect(screen.getByText('수치 검사: 판단 보류')).toBeTruthy();
    expect(screen.getByText(/숨김·누락·선택 영역/)).toBeTruthy();
    attachAssessment(source, completeAssessment);
    expect(qualityForSource(source)).not.toBeNull();
    expect(qualityForSource(source)).not.toHaveProperty('assessment');
  });

  it('reports nonfinite samples as a numerical failure without diagnosing physical failure or cause', () => {
    const source = qualityAssessmentSource();
    Object.assign(source.coverage, { validCount: 4, nonfiniteCount: 1 });
    Object.assign(source.quality!, { validCount: 4, nonfiniteCount: 1, completeSupport: false, sampleFraction: .75 });
    attachAssessment(source, nonfiniteAssessment);
    render(<ResultQualityDetails source={source} />);
    expect(screen.getByText('수치 검사: 실패')).toBeTruthy();
    expect(screen.getByText('물리적 타당성: 판단 보류')).toBeTruthy();
    expect(screen.getByText(/솔버 로그와 원본 내보내기/)).toBeTruthy();
    expect(screen.getAllByRole('listitem')).toHaveLength(5); // 3 next checks + 2 raw limitations
    expect(screen.getByText('75% (3개)')).toBeTruthy();
    attachAssessment(source, incompleteAssessment);
    expect(qualityForSource(source)).not.toHaveProperty('assessment');
  });

  it.each([
    null, true, [], 'success', {},
    { ...completeAssessment, schemaVersion: 'future.v2' },
    { ...completeAssessment, scope: 'simulation' },
    { ...completeAssessment, physicalStatus: 'success' },
    { ...completeAssessment, numericalStatus: 'failure' },
    { ...completeAssessment, finiteSampleStatus: 'failure' },
    { ...completeAssessment, domainSupportStatus: 'abstain' },
    { ...completeAssessment, recommendationIds: [] },
    { ...completeAssessment, recommendationIds: ['run_solver'] },
    { ...completeAssessment, recommendationIds: ['establish_model_specific_validation', 'establish_model_specific_validation'] },
    { ...completeAssessment, recommendationIds: 'establish_model_specific_validation' },
    { ...completeAssessment, arbitraryDiagnosis: 'cooling_rate_too_high' },
  ])('drops only malformed or conflicting assessment %j', assessment => {
    const source = attachAssessment(qualityAssessmentSource(), assessment);
    const snapshot = JSON.stringify(source);
    const parsed = qualityForSource(source);
    expect(parsed).not.toBeNull();
    expect(parsed).not.toHaveProperty('assessment');
    expect(parsed!.sampleFraction).toBe(.6);
    render(<ResultQualityDetails source={source} />);
    expect(screen.queryByRole('region', { name: '선택 프레임 수치 검사' })).toBeNull();
    expect(screen.getByText('60% (3개)')).toBeTruthy();
    expect(JSON.stringify(source)).toBe(snapshot);
  });

  it('preserves legacy identity and measurements without inventing an assessment', () => {
    const source = qualityAssessmentSource();
    expect(qualityForSource(source)).toBe(source.quality);
    render(<ResultQualityDetails source={source} />);
    expect(screen.queryByRole('region', { name: '선택 프레임 수치 검사' })).toBeNull();
    expect(screen.getByText('60% (3개)')).toBeTruthy();
  });

  it('does not let a valid assessment rescue contradictory parent counts or completeness', () => {
    const source = attachAssessment(qualityAssessmentSource(), completeAssessment);
    source.coverage.expectedCount = 6;
    expect(qualityForSource(source)).toBeNull();
  });

  it('preserves valid measured widths when only the optional assessment is invalid', () => {
    const source = qualityAssessmentSource();
    Object.assign(source.quality!, {
      semanticAuthority: 'declared_phase_fraction', interfaceStatus: 'measured',
      axisIntercepts: [{ axis: 'x', completeCount: 1, boundaryCensoredCount: 0, sameSideExcursionCount: 0, minimum: 3.2, median: 3.2, maximum: 3.2 }],
      limitations: ['AXIS_INTERCEPT_NOT_INTRINSIC_NORMAL_WIDTH', 'DIAGNOSTIC_THRESHOLDS_NOT_PHYSICAL_VALIDATION', 'NOT_EQUIVALENT_TO_WIDTHINT', 'COORDINATE_UNIT_UNKNOWN'],
    });
    attachAssessment(source, { ...completeAssessment, physicalStatus: 'success' });
    expect(qualityForSource(source)).not.toHaveProperty('assessment');
    render(<ResultQualityDetails source={source} />);
    expect(screen.getByText(/중앙값 3.2/)).toBeTruthy();
    expect(screen.getByText('60% (3개)')).toBeTruthy();
    expect(screen.queryByRole('region', { name: '선택 프레임 수치 검사' })).toBeNull();
    attachAssessment(source, completeAssessment);
    expect(qualityForSource(source)).toBe(source.quality);
  });
});
