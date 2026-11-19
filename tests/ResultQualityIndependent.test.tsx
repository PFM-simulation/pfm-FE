import { act, cleanup, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AnalysisEvidenceSource } from '@/lib/api/analysisEvidence';
import type { ResultAnalysisContext, ResultRenderedFrame } from '@/lib/api/resultAnalysis';
import { qualityForSource } from '@/lib/api/resultQuality';
import { paintResultScaleBar, resultScaleBar } from '@/lib/resultScaleBar';
import { ResultQualityDetails } from '@/components/simulation/evidence/ResultQualityDetails';
import { useResultCoordinateUnit } from '@/components/simulation/viewer/useResultCoordinateUnit';
import { notifyAuthSessionChanged } from '@/lib/authSessionEvents';

const mocks = vi.hoisted(() => ({ context: vi.fn() }));
vi.mock('@/lib/api/resultAnalysis', () => ({ resolveResultAnalysisContext: mocks.context }));

// Independent analytic source: phi=x/8 at x={0,2,4,6,8}. Three of five
// samples are inside (0.1,0.9); the interpolated x-intercepts are 0.8 and 7.2.
function source(): AnalysisEvidenceSource {
  return {
    simulationId: 'simulation', jobId: 'job', resultId: 'result', fieldName: 'phi', outputTimestep: 7,
    arrayAssociation: 'point', component: 'scalar', contentVersion: 'a'.repeat(64), sourceBytesSha256: 'b'.repeat(64),
    physicalTime: 2, physicalTimeUnit: 's', fieldUnit: null, coordinateUnit: 'um', semanticAuthority: 'source_profile',
    scope: 'whole_domain', bounds: [0, 8, 0, 0, 0, 0], dimension: 1,
    statistics: { minimum: 0, maximum: 1, mean: .5, spatialMean: .5 },
    coverage: { expectedCount: 5, selectedCount: 5, validCount: 5, nonfiniteCount: 0, hiddenCount: 0, duplicateCount: 0, ghostCountsScope: 'whole_grid' },
    files: [], guideVersion: null, admittedClaims: [], claimEvidence: {}, restrictedClaims: [], limitations: [], qualifiers: [],
    quality: {
      schemaVersion: 'pfm.result_quality_display.v1', verdict: 'descriptive_only', causalAttribution: 'not_established',
      validCount: 5, selectedCount: 5, nonfiniteCount: 0, hiddenCount: 0, completeSupport: true,
      bandStatus: 'available', semanticAuthority: 'declared_phase_fraction', lowerThreshold: .1, upperThreshold: .9,
      bandInterval: 'open', bandPolicy: 'diagnostic_not_defect_threshold', sampleCount: 3, sampleFraction: 3 / 5,
      spatialFraction: null, measureKind: 'length', interfaceStatus: 'measured',
      measurement: 'apparent_axis_aligned_threshold_intercept_width', coordinateUnit: 'um',
      axisIntercepts: [{ axis: 'x', completeCount: 1, boundaryCensoredCount: 0, sameSideExcursionCount: 0, minimum: 6.4, median: 6.4, maximum: 6.4 }],
      limitations: ['AXIS_INTERCEPT_NOT_INTRINSIC_NORMAL_WIDTH', 'DIAGNOSTIC_THRESHOLDS_NOT_PHYSICAL_VALIDATION', 'NOT_EQUIVALENT_TO_WIDTHINT'],
    },
  };
}

const frame: ResultRenderedFrame = { resultId: 'result', fieldName: 'phi', outputTimestep: 7, contentVersion: 'a'.repeat(64), physicalTime: 2, arrayAssociation: 'point', component: 'scalar', sourceKind: 'original' };
function contextFor(selected = frame, unit: string | null = 'um'): ResultAnalysisContext {
  return {
    ...selected, analysisContextId: 'c'.repeat(64), chatAnalysisAvailable: true, simulationId: 'simulation', jobId: 'job',
    readOnly: true, sessionId: 'session', coordinateUnit: unit, physicalTimeUnit: 's', physicalTimeSeconds: selected.physicalTime,
    fieldUnit: null, fieldSemantic: 'unverified', arrayMetadataVerified: false,
    requestedTime: { mode: 'output_timestep', timestep: selected.outputTimestep }, timeDeltaSeconds: 0,
    region: { scope: 'whole_domain' }, totalSizeBytes: 1024, totalFiles: 1, warnings: [],
  };
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}

beforeEach(() => { vi.resetAllMocks(); mocks.context.mockResolvedValue(contextFor()); });
afterEach(cleanup);

describe('independent quality report boundary', () => {
  it('retains the analytic width and unweighted sample fraction without claiming a physical verdict', () => {
    const selected = source();
    expect(qualityForSource(selected)).toBe(selected.quality);
    render(<ResultQualityDetails source={selected} />);
    expect(screen.getByText('60% (3개)')).toBeTruthy();
    expect(screen.getByText(/중앙값 6.4/)).toBeTruthy();
    expect(screen.getByText(/물리적 타당성과 원인은 별도 검증/)).toBeTruthy();
    expect(screen.getByText(/한 시점의 관측/)).toBeTruthy();
  });

  it.each([
    ['missing grid point', (s: AnalysisEvidenceSource) => { s.coverage.expectedCount = 6; }],
    ['hidden point', (s: AnalysisEvidenceSource) => { s.coverage.hiddenCount = s.quality!.hiddenCount = 1; }],
    ['vector magnitude', (s: AnalysisEvidenceSource) => { s.component = 'magnitude'; }],
    ['cell width', (s: AnalysisEvidenceSource) => { s.arrayAssociation = 'cell'; }],
    ['ROI width', (s: AnalysisEvidenceSource) => { s.scope = 'roi'; s.quality!.completeSupport = false; }],
    ['wrong unit', (s: AnalysisEvidenceSource) => { s.quality!.coordinateUnit = 'mm'; }],
    ['width outside domain', (s: AnalysisEvidenceSource) => { s.quality!.axisIntercepts[0].maximum = 9; }],
    ['wrong occupancy denominator', (s: AnalysisEvidenceSource) => { s.quality!.sampleFraction = .75; }],
    ['point count disguised as spatial fraction', (s: AnalysisEvidenceSource) => { s.quality!.spatialFraction = .6; }],
    ['missing active axis', (s: AnalysisEvidenceSource) => { s.bounds[3] = 4; s.dimension = 2; s.quality!.measureKind = 'area'; }],
    ['duplicate axis', (s: AnalysisEvidenceSource) => { s.quality!.axisIntercepts.push({ ...s.quality!.axisIntercepts[0] }); }],
    ['boolean count', (s: AnalysisEvidenceSource) => { s.quality!.sampleCount = true as unknown as number; }],
    ['boolean width', (s: AnalysisEvidenceSource) => { s.quality!.axisIntercepts[0].minimum = true as unknown as number; }],
    ['nonfinite width', (s: AnalysisEvidenceSource) => { s.quality!.axisIntercepts[0].maximum = Infinity; }],
    ['null axis row', (s: AnalysisEvidenceSource) => { s.quality!.axisIntercepts = [null as never]; }],
    ['unavailable band with measured width', (s: AnalysisEvidenceSource) => { Object.assign(s.quality!, { bandStatus: 'unavailable', sampleCount: null, sampleFraction: null }); }],
    ['missing diagnostic qualifier', (s: AnalysisEvidenceSource) => { s.quality!.limitations = ['AXIS_INTERCEPT_NOT_INTRINSIC_NORMAL_WIDTH']; }],
    ['out-of-range normalized field', (s: AnalysisEvidenceSource) => { s.statistics.maximum = 1.01; }],
    ['overflowing measured span', (s: AnalysisEvidenceSource) => { s.bounds = [-Number.MAX_VALUE, Number.MAX_VALUE, 0, 0, 0, 0]; }],
  ])('hides malformed optional quality: %s', (_name, mutate) => {
    const selected = source(); mutate(selected);
    expect(() => qualityForSource(selected)).not.toThrow();
    expect(qualityForSource(selected)).toBeNull();
    expect(render(<ResultQualityDetails source={selected} />).container.textContent).toBe('');
  });

  it('keeps coordinate widths explicitly uncalibrated when units are unknown', () => {
    const selected = source(); selected.coordinateUnit = selected.quality!.coordinateUnit = null;
    expect(qualityForSource(selected)).toBeNull();
    selected.quality!.limitations.push('COORDINATE_UNIT_UNKNOWN');
    expect(qualityForSource(selected)).toBe(selected.quality);
    render(<ResultQualityDetails source={selected} />);
    expect(screen.getByText(/좌표 단위 미확인/)).toBeTruthy();
  });

  it('keeps ranked amplitude numerical and cell measure separate from sample count', () => {
    const selected = source(); selected.fieldName = 'rP2'; selected.arrayAssociation = 'cell';
    // Two equal band samples in cells of lengths 1 and 3; a third, length 6,
    // is outside the band. Count fraction 2/3 differs from length fraction 4/10.
    Object.assign(selected.coverage, { expectedCount: 3, selectedCount: 3, validCount: 3 });
    Object.assign(selected.quality!, { validCount: 3, selectedCount: 3, sampleCount: 2, sampleFraction: 2 / 3, spatialFraction: .4, semanticAuthority: 'numerical_range_only', interfaceStatus: 'not_applicable', axisIntercepts: [] });
    expect(qualityForSource(selected)).toBe(selected.quality);
    render(<ResultQualityDetails source={selected} />);
    expect(screen.getByText('40%')).toBeTruthy();
    expect(screen.getByText(/화학적 상분율 또는 계면 영역으로 해석하지 않습니다/)).toBeTruthy();
    expect(screen.queryByText(/축 방향 겉보기 계면 폭/)).toBeNull();
  });

  it('keeps optional legacy reports absent without inventing quality', () => {
    const selected = source(); delete selected.quality;
    expect(qualityForSource(selected)).toBeNull();
  });
});

describe('independent physical scale oracle', () => {
  it('gives identical physical lengths under a coordinate-unit change', () => {
    // Both viewports span 200 micrometres vertically; only coordinate notation differs.
    const view = { width: 1000, height: 400, parallelProjection: true };
    const micrometres = resultScaleBar({ ...view, parallelScale: 100 }, 'um')!;
    const millimetres = resultScaleBar({ ...view, parallelScale: .1 }, 'mm')!;
    expect(micrometres.label).toBe('50 µm'); expect(millimetres.label).toBe(micrometres.label);
    expect(millimetres.pixels).toBeCloseTo(micrometres.pixels);
    expect(millimetres.coordinateLength * 1000).toBeCloseTo(micrometres.coordinateLength);
  });

  it('paints the same physical fraction into a canvas with twice the CSS resolution', () => {
    const bar = resultScaleBar({ width: 1000, height: 400, parallelScale: 100, parallelProjection: true }, 'um')!;
    const ctx = { canvas: { height: 800 }, save: vi.fn(), restore: vi.fn(), measureText: () => ({ width: 80 }), fillRect: vi.fn(), fillText: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), stroke: vi.fn() };
    paintResultScaleBar(ctx as unknown as CanvasRenderingContext2D, bar, 2);
    // A 50 um line in a 200 um vertical field occupies 1/4 of 800 physical pixels.
    expect(ctx.moveTo).toHaveBeenCalledWith(32, 752);
    expect(ctx.lineTo).toHaveBeenCalledWith(232, 752);
    expect(ctx.fillText).toHaveBeenCalledWith('50 µm', 32, 728);
  });

  it('changes pixels per micrometre when a pane is resized with its camera unchanged', () => {
    const camera = { width: 1000, parallelScale: 100, parallelProjection: true };
    const short = resultScaleBar({ ...camera, height: 400 }, 'um')!;
    const tall = resultScaleBar({ ...camera, height: 800 }, 'um')!;
    // Both cameras span 200 um; the 800 px pane has four pixels/um instead of two.
    expect(short.pixels / short.coordinateLength).toBe(2);
    expect(tall.pixels / tall.coordinateLength).toBe(4);
  });

  it.each([null, 'voxel', 'µm', 'um?', ''])('does not guess a declared physical unit from %s', unit => {
    expect(resultScaleBar({ width: 1000, height: 400, parallelScale: 100, parallelProjection: true }, unit)).toBeNull();
  });
});

describe('owned coordinate metadata races', () => {
  it('pins the original frame metadata, then reuses immutable units across playback loading', async () => {
    const hook = renderHook(({ selected }) => useResultCoordinateUnit('session', selected), { initialProps: { selected: frame as ResultRenderedFrame | null } });
    await waitFor(() => expect(hook.result.current).toBe('um'));
    expect(mocks.context.mock.calls[0][1]).toMatchObject({ expectedContentVersion: frame.contentVersion, expectedPhysicalTime: 2, time: { mode: 'output_timestep', timestep: 7 } });
    hook.rerender({ selected: null }); expect(hook.result.current).toBeNull();
    hook.rerender({ selected: { ...frame, outputTimestep: 42, contentVersion: 'c'.repeat(64), physicalTime: 3 } });
    expect(hook.result.current).toBe('um'); expect(mocks.context).toHaveBeenCalledOnce();
  });

  it('rejects a late prior field response and cancels it when the selected field changes', async () => {
    const old = deferred<ResultAnalysisContext>(), next = { ...frame, fieldName: 'rP2' };
    mocks.context.mockReturnValueOnce(old.promise).mockResolvedValueOnce(contextFor(next, 'nm'));
    const hook = renderHook(({ selected }) => useResultCoordinateUnit('session', selected), { initialProps: { selected: frame } });
    const oldSignal = mocks.context.mock.calls[0][2].signal as AbortSignal;
    hook.rerender({ selected: next });
    expect(oldSignal.aborted).toBe(true); await waitFor(() => expect(hook.result.current).toBe('nm'));
    await act(async () => old.resolve(contextFor(frame, 'mm')));
    expect(hook.result.current).toBe('nm');
  });

  it('clears cached units on account replacement and rejects a late response from that account', async () => {
    const stale = deferred<ResultAnalysisContext>(); mocks.context.mockReturnValueOnce(stale.promise).mockResolvedValueOnce(contextFor(frame, null));
    const hook = renderHook(() => useResultCoordinateUnit('session', frame));
    const oldSignal = mocks.context.mock.calls[0][2].signal as AbortSignal;
    act(() => notifyAuthSessionChanged());
    expect(oldSignal.aborted).toBe(true);
    await act(async () => stale.resolve(contextFor(frame, 'mm')));
    expect(hook.result.current).toBeNull(); expect(mocks.context).toHaveBeenCalledTimes(2);
  });

  it.each([
    { readOnly: 'false' }, { readOnly: 1 }, { contentVersion: 'c'.repeat(64) },
    { physicalTime: 99 }, { sessionId: 'another-session' }, { coordinateUnit: 'grid' },
  ])('does not display a scale for malformed or unbound metadata %j', async changed => {
    mocks.context.mockResolvedValue({ ...contextFor(), ...changed });
    const hook = renderHook(() => useResultCoordinateUnit('session', frame));
    await act(async () => {});
    expect(hook.result.current).toBeNull();
  });
});
