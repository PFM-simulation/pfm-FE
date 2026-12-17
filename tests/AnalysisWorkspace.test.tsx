import { act, cleanup, fireEvent, render, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { analysisModel } from './fixtures/analysisModel';
import { computeAnalysis } from '@/components/simulation/viewer/analysis/analysisCompute';
import { analysisToolRegistry, analysisTools, createDefaultAnalysisConfig } from '@/components/simulation/viewer/analysis/analysisRegistry';
import type { AnalysisInstance, AnalysisType } from '@/components/simulation/viewer/analysis/analysisTypes';
import { AnalysisWorkspace, AnalysisShortcuts, LineProfileShortcut } from '@/components/simulation/viewer/analysis/AnalysisWorkspace';
import { useAnalysisWorkspace } from '@/components/simulation/viewer/analysis/useAnalysisWorkspace';
import { parseCustomFieldExpression } from '@/components/simulation/viewer/vtkCustomField';
import { serializeAnalysis } from '@/components/simulation/viewer/analysis/analysisExport';
import { ANALYSIS_HELP_STEPS } from '@/components/simulation/viewer/analysis/analysisHelp';
import { VisualizationDownloadAvailabilityProvider } from '@/components/simulation/viewer/downloads/VisualizationDownloadAvailability';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers(); });
const model = analysisModel();
const instance = (type: AnalysisType, config: Partial<AnalysisInstance['config']> = {}): AnalysisInstance => ({
  id: 'analysis-1', type, field: 'TEMP', enabled: true, visible: true, collapsed: false, source: { kind: 'original' }, config: { ...createDefaultAnalysisConfig(model, 'TEMP'), ...config },
});

describe('loaded-field analysis', () => {
  it('calculates statistics, percentiles and inclusive histogram counts', () => {
    const stats = computeAnalysis(model, instance('statistics')).rows[0];
    expect(stats).toMatchObject({ count: 6, min: 0, max: 4, mean: 2, median: 2, sum: 12, percentile25: 1.25, percentile75: 2.75 });
    expect(stats.standardDeviation).toBeCloseTo(Math.sqrt(10 / 6));
    const result = computeAnalysis(model, instance('histogram', { min: 1, max: 3, bins: 2 }));
    expect(result.rows.map(row => row.count)).toEqual([1, 3]);
    expect(result.summary?.count).toBe(4);
    expect(() => computeAnalysis(model, instance('histogram', { min: 3, max: 1 }))).toThrow();
  });
  it('extracts independent thresholds and nearest slice without modifying the source', () => {
    expect(computeAnalysis(model, instance('threshold', { min: 0, max: 1 })).rows[0].count).toBe(2);
    expect(computeAnalysis(model, instance('threshold', { min: 3, max: 4 })).rows[0].count).toBe(2);
    expect(computeAnalysis(model, instance('slice', { axis: 0, position: 0.8 })).rows[0]).toMatchObject({ coordinate: 1, count: 2 });
    expect(() => computeAnalysis(model, instance('slice', { axis: 1 }))).toThrow('한 층');
    expect(model.pointCount).toBe(6);
  });
  it('interpolates 2D contour lines and 3D isosurfaces on the correct plane', () => {
    const contour = computeAnalysis(model, instance('contour', { isoValues: '1.5, 2.5' })).geometry!;
    expect(contour.lines!.length).toBeGreaterThan(0);
    expect(contour.polygons!.length).toBe(0);
    const cube = analysisModel([[0, 1], [0, 1], [0, 1]], x => x);
    const surface = computeAnalysis(cube, instance('contour', { isoValues: '0.5' })).geometry!;
    expect(surface.polygons!.length).toBeGreaterThan(0);
    for (let index = 0; index < surface.points.length; index += 3) expect(surface.points[index]).toBeCloseTo(0.5);
  });
  it('uses physical spacing for gradient and integral, rejecting sampled integral', () => {
    const result = computeAnalysis(model, instance('gradient', { component: 'magnitude', outputName: 'grad' }));
    for (const value of result.derived!.values) expect(value).toBeCloseTo(Math.sqrt(2));
    expect(computeAnalysis(model, instance('integrate')).rows[0]).toMatchObject({ sum: 12, average: 2, integral: 8, dimension: 2 });
    expect(computeAnalysis({ ...model, sampled: true }, instance('integrate')).rows[0].integral).toBeNull();
    const uneven = analysisModel([[0, 1, 3], [0], [0, 2]], () => 2);
    expect(computeAnalysis(uneven, instance('integrate')).rows[0].integral).toBe(12);
  });
  it('detects face connectivity without joining diagonal regions', () => {
    const diagonal = analysisModel([[0, 1], [0], [0, 1]], (x, y, z) => x === z ? 1 : 0);
    const result = computeAnalysis(diagonal, instance('connectivity', { min: 1, max: 1 }));
    expect(result.summary?.regions).toBe(2);
    expect(result.rows.map(row => row.count)).toEqual([1, 1]);
    expect(() => computeAnalysis({ ...diagonal, sampled: true }, instance('connectivity'))).toThrow('샘플링');
  });
  it('reuses restricted parser for math functions, blocks JS, and exports safely', () => {
    expect(computeAnalysis(model, instance('calculator', { expression: 'sqrt(TEMP*TEMP)', outputName: 'result' })).derived!.values).toEqual(model.scalars);
    for (const expression of ['globalThis.alert(1)', 'TEMP.constructor', 'TEMP; alert(1)', 'Function(TEMP)', 'TEMP[0]']) expect(parseCustomFieldExpression(expression, ['TEMP']).ok).toBe(false);
    const csv = serializeAnalysis(instance('statistics'), { columns: ['field'], rows: [{ field: '=cmd()' }] }, 'csv');
    expect(csv).toContain("'=cmd()");
  });
  it('keeps probe coordinates across field updates and rejects missing inputs', () => {
    expect(computeAnalysis(model, instance('probe', { coordinate: [1.1, 0, 2] })).rows[0]).toMatchObject({ x: 1, z: 2, value: 3 });
    expect(() => computeAnalysis(model, { ...instance('statistics'), field: 'missing' })).toThrow('로드되어');
    expect(() => computeAnalysis(model, { ...instance('statistics'), source: { kind: 'analysis', instanceId: 'a' } })).toThrow('아직');
  });
});

describe('analysis instances and registry UI', () => {
  it('preserves activation and configuration when folding or hiding all tools', () => {
    const hook = renderHook(() => useAnalysisWorkspace(model, 'owner', 0));
    const original = hook.result.current.instances;
    act(() => hook.result.current.updateDisplay({ collapsed: false, visible: false }));
    expect(hook.result.current.instances.every(item => !item.collapsed && !item.visible)).toBe(true);
    hook.result.current.instances.forEach((item, index) => {
      expect(item.enabled).toBe(original[index].enabled);
      expect(item.config).toEqual(original[index].config);
    });
    act(() => hook.result.current.updateDisplay({ collapsed: true, visible: true }));
    expect(hook.result.current.instances).toEqual(original);
  });
  it('terminates old timestep workers, drops late replies, and avoids recalculation on collapse', () => {
    vi.useFakeTimers();
    class WorkerMock {
      static workers: WorkerMock[] = [];
      onmessage: ((event: MessageEvent) => void) | null = null;
      onerror: (() => void) | null = null;
      requests: Array<{ requestId: number; instances?: AnalysisInstance[] }> = [];
      terminated = false;
      constructor() { WorkerMock.workers.push(this); }
      postMessage(request: { requestId: number; instances?: AnalysisInstance[] }) { this.requests.push(request); }
      terminate() { this.terminated = true; }
    }
    vi.stubGlobal('Worker', WorkerMock);
    const hook = renderHook(({ data, step }) => useAnalysisWorkspace(data, 'owner', step), { initialProps: { data: model, step: 0 } });
    expect(WorkerMock.workers).toHaveLength(0);
    act(() => hook.result.current.add('statistics'));
    act(() => vi.advanceTimersByTime(130));
    const old = WorkerMock.workers[0];
    const id = hook.result.current.instances.at(-1)!.id;
    const oldRequest = old.requests.at(-1)!;
    act(() => old.onmessage?.({ data: { requestId: oldRequest.requestId, outcomes: { [id]: { result: computeAnalysis(model, instance('statistics')) } } } } as MessageEvent));
    expect(hook.result.current.outcomes[id].result!.rows[0].mean).toBe(2);
    act(() => hook.result.current.update(id, { collapsed: true, visible: false }));
    act(() => vi.advanceTimersByTime(130));
    expect(old.requests).toHaveLength(3);
    hook.rerender({ data: { ...model }, step: 1 });
    expect(old.terminated).toBe(true);
    act(() => old.onmessage?.({ data: { requestId: oldRequest.requestId, outcomes: { [id]: { error: 'stale' } } } } as MessageEvent));
    expect(hook.result.current.outcomes[id]).toBeUndefined();
  });

  it('keeps singleton view controls unique even when queued together', () => {
    const hook = renderHook(() => useAnalysisWorkspace(model, 'owner', 0));
    act(() => { hook.result.current.add('colorMap'); hook.result.current.add('colorMap'); });
    expect(hook.result.current.instances).toHaveLength(analysisTools.length);
    expect(hook.result.current.focused?.type).toBe('colorMap');
  });

  it('uses unique registry entries and exactly five canvas shortcuts', () => {
    expect(new Set(analysisTools.map(tool => tool.type)).size).toBe(analysisTools.length);
    expect(analysisTools.filter(tool => tool.shortcut).map(tool => tool.type)).toEqual(['probe', 'slice', 'threshold', 'contour', 'profile']);
    for (const tool of analysisTools) {
      expect(analysisToolRegistry[tool.type].description).toBeTruthy();
      expect(ANALYSIS_HELP_STEPS[tool.type].length).toBeGreaterThan(0);
    }
  });
  it('keeps one card per type, allows re-adding after deletion, and restores defaults on result change', () => {
    const hook = renderHook(({ owner }) => useAnalysisWorkspace(model, owner, 0), { initialProps: { owner: 'one' } });
    const first = hook.result.current.instances.find(item => item.type === 'threshold')!;
    act(() => hook.result.current.update(first.id, { visible: false, collapsed: true, field: 'ip1' }));
    act(() => { hook.result.current.add('threshold'); hook.result.current.add('threshold'); });
    expect(hook.result.current.instances).toHaveLength(analysisTools.length);
    expect(hook.result.current.instances.find(item => item.type === 'threshold')).toMatchObject({ id: first.id, field: 'ip1', visible: false, collapsed: false, enabled: true });
    act(() => hook.result.current.remove(first.id));
    expect(hook.result.current.instances).toHaveLength(analysisTools.length - 1);
    act(() => { hook.result.current.add('threshold'); hook.result.current.add('threshold'); });
    expect(hook.result.current.instances).toHaveLength(analysisTools.length);
    expect(hook.result.current.instances.find(item => item.type === 'threshold')?.id).not.toBe(first.id);
    hook.rerender({ owner: 'two' });
    expect(hook.result.current.instances.map(item => item.type)).toEqual(analysisTools.map(tool => tool.type));
    expect(hook.result.current.instances.every(item => item.collapsed)).toBe(true);
    expect(hook.result.current.instances.filter(item => item.enabled).map(item => item.type)).toEqual(['colorMap', 'range']);
  });
  it('keeps thickness in the desktop toolbar and offers a direct mobile shortcut only for eligible results', () => {
    function Surface({ mobile, expanded, id }: { mobile: boolean; expanded: boolean; id?: string }) {
      const controller = useAnalysisWorkspace(null, 'one', null);
      return <AnalysisShortcuts controller={controller} expanded={expanded} onExpandedChange={() => undefined}
        isMobile={mobile} thicknessResultId={id} />;
    }
    const view = render(<Surface mobile={false} expanded id="one" />);
    const toolbar = view.getByRole('toolbar', { name: '분석 도구 바로가기' });
    expect(toolbar.querySelectorAll('button')).toHaveLength(5);
    expect(toolbar.lastElementChild?.getAttribute('title')).toBe('계면 두께 분석');
    view.rerender(<Surface mobile={false} expanded={false} id="one" />);
    expect(view.queryByRole('toolbar')).toBeNull();
    view.rerender(<Surface mobile expanded={false} id="one" />);
    expect(view.getByRole('toolbar').querySelectorAll('button')).toHaveLength(1);
    expect(view.getByRole('button', { name: '계면 두께 분석' })).toBeTruthy();
    view.rerender(<Surface mobile expanded />);
    expect(view.queryByRole('toolbar')).toBeNull();
  });
  it('searches categories and shortcuts reopen existing cards without duplicates', () => {
    function Surface() {
      const controller = useAnalysisWorkspace(model, 'one', 0);
      return <><LineProfileShortcut controller={controller} /><AnalysisShortcuts controller={controller} expanded onExpandedChange={() => undefined} /><AnalysisWorkspace controller={controller} model={model} onLegacyReset={() => undefined}>{null}</AnalysisWorkspace></>;
    }
    const view = render(<Surface />);
    const profileShortcut = view.container.querySelector<HTMLButtonElement>('[data-vtk-line-profile-shortcut]')!;
    expect(view.container.querySelectorAll('[data-vtk-line-profile-shortcut]')).toHaveLength(1);
    expect(view.container.querySelectorAll('[aria-label="분석 도구 바로가기"] button')).toHaveLength(4);
    expect(view.container.querySelector('[aria-label="분석 도구 바로가기"] [aria-label="프로파일 열기"]')).toBeNull();
    fireEvent.click(profileShortcut);
    expect(view.container.querySelector('[data-analysis-id="analysis-default-profile"] [aria-expanded]')?.getAttribute('aria-expanded')).toBe('true');
    const defaultThreshold = view.container.querySelector('[data-analysis-id="analysis-default-threshold"]')!;
    expect(defaultThreshold.querySelector('header')?.textContent).toBe('Threshold');
    expect(defaultThreshold.querySelector('[aria-label="Threshold 상태"]')).toBeNull();
    const activation = defaultThreshold.querySelector<HTMLButtonElement>('[aria-label="Threshold 분석 활성화"]')!;
    expect(activation.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(activation);
    expect(activation.getAttribute('aria-pressed')).toBe('true');
    expect(defaultThreshold.querySelector('[aria-expanded]')?.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(activation);
    expect(view.container.querySelectorAll('[data-analysis-category]')).toHaveLength(7);
    for (const tool of analysisTools) {
      const card = view.container.querySelector(`[data-analysis-id="analysis-default-${tool.type}"]`);
      expect(card?.closest('[data-analysis-category]')?.getAttribute('data-analysis-category')).toBe(tool.category);
    }
    fireEvent.click(view.getByRole('button', { name: 'Threshold 열기' }));
    fireEvent.click(view.getByRole('button', { name: 'Threshold 열기' }));
    expect(view.container.querySelectorAll('[data-analysis-id]')).toHaveLength(analysisTools.length);
    expect(view.container.querySelectorAll('[data-analysis-category="spatial"] [data-analysis-id]')).toHaveLength(4);
    fireEvent.click(view.getByRole('button', { name: '분석 추가' }));
    fireEvent.change(view.getByRole('textbox', { name: '분석 도구 검색' }), { target: { value: 'Histogram' } });
    expect(view.getByRole('heading', { name: '정량 분석', level: 4 })).toBeTruthy();
    const histogramOption = view.getByRole('button', { name: /Histogram.*추가됨/ }) as HTMLButtonElement;
    expect(histogramOption.disabled).toBe(true);
    expect(view.container.querySelectorAll('[data-analysis-id]')).toHaveLength(analysisTools.length);
  });

  it('keeps analysis available while hiding the desktop export tool', () => {
    function Surface() {
      const controller = useAnalysisWorkspace(model, 'desktop', 0);
      return <VisualizationDownloadAvailabilityProvider enabled={false}>
        <AnalysisWorkspace controller={controller} model={model} onLegacyReset={() => undefined}>{null}</AnalysisWorkspace>
      </VisualizationDownloadAvailabilityProvider>;
    }
    const view = render(<Surface />);
    expect(view.container.querySelector('[data-analysis-id="analysis-default-threshold"]')).toBeTruthy();
    expect(view.container.querySelector('[data-analysis-id="analysis-default-export"]')).toBeNull();
    fireEvent.click(view.getByRole('button', { name: '분석 추가' }));
    expect(view.queryByRole('button', { name: /^Export/ })).toBeNull();
  });
});
