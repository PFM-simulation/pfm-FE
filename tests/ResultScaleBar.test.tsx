import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { resultScaleBar } from '@/lib/resultScaleBar';
import { ResultScaleBar } from '@/components/simulation/viewer/ResultScaleBar';
const view = { width: 800, height: 400, parallelScale: 100, parallelProjection: true };
afterEach(cleanup);
it('matches the analytical parallel projection and retains true physical length after zoom', () => {
  const bar = resultScaleBar(view, 'um')!;
  expect(bar.label).toBe('50 µm'); expect(bar.pixels).toBe(100);
  const zoom = resultScaleBar({ ...view, parallelScale: 50 }, 'um')!;
  expect(zoom.label).toBe('20 µm'); expect(zoom.pixels).toBe(80);
  expect(zoom.coordinateLength / zoom.pixels).toBe(.25);
});
it('is independent of canvas resolution when given the same CSS viewport', () => {
  const bar = resultScaleBar(view, 'um')!;
  for (const dpr of [1, 2, 3]) expect(bar.pixels * dpr / (view.height * dpr)).toBe(bar.coordinateLength / (2 * view.parallelScale));
});
it('converts only declared coordinate units and fits a small mobile pane', () => {
  const bar = resultScaleBar({ width: 320, height: 300, parallelScale: .0001, parallelProjection: true }, 'm')!;
  expect(bar.label).toBe('20 µm'); expect(bar.pixels).toBeCloseTo(30); expect(bar.pixels).toBeLessThan(320 * .22);
});
it.each([null, undefined, 'pixel', 'mm?'])('does not assign physical length for unknown unit %s', unit => {
  expect(resultScaleBar(view, unit)).toBeNull(); render(<ResultScaleBar bar={resultScaleBar(view, unit)} />); expect(screen.queryByTestId('result-scale-bar')).toBeNull();
});
it.each([{ parallelProjection: false }, { parallelScale: 0 }, { parallelScale: NaN }, { height: Infinity }, { width: 40 }])('hides unsupported or invalid projections %j', changed => {
  expect(resultScaleBar({ ...view, ...changed }, 'um')).toBeNull();
});
it('exposes the same length as accessible text and graphical bar', () => {
  render(<ResultScaleBar bar={resultScaleBar(view, 'um')} />);
  expect(screen.getByLabelText('물리 길이 스케일 50 µm').getAttribute('data-coordinate-length')).toBe('50');
});
