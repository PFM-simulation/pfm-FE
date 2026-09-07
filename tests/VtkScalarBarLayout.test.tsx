import { expect, it, vi } from 'vitest';
import { createScalarBarAutoLayout } from '@/components/simulation/viewer/vtkScalarBarLayout';

it('lays out a horizontal bottom title without replacing frozen VTK methods', () => {
  const actor = { getAxisTextStyle: () => ({ fontSize: 16 }), getTickTextStyle: () => ({}),
    getAxisTitlePixelOffset: () => 6, getTickLabelPixelOffset: () => 6,
    getBoxPosition: () => [-0.8, -0.7], getBoxSize: () => [0.2, 1.2] };
  const box = [0, 0];
  const helper = Object.freeze({ getLastSize: () => [800, 600], getAxisTextStyle: () => ({}),
    getTickTextStyle: () => ({}), getBoxSizeByReference: () => box,
    setTopTitle: vi.fn(), setAxisTitlePixelOffset: vi.fn(), setTickLabelPixelOffset: vi.fn(),
    setBoxPosition: vi.fn(), updateTextureAtlas: () => ({ titleHeight: 16 }), recomputeBarSegments: vi.fn(),
    createPolyDataForOneLabel: vi.fn(),
  });
  const original = helper.createPolyDataForOneLabel;
  const layout = createScalarBarAutoLayout(actor);
  expect(() => { layout(helper); layout(helper); }).not.toThrow();
  expect(helper.createPolyDataForOneLabel).toBe(original);
  expect(helper.setTopTitle).toHaveBeenLastCalledWith(true);
  expect(helper.setBoxPosition).toHaveBeenLastCalledWith([-0.8, -0.7 + 44 / 600]);
  expect(helper.setAxisTitlePixelOffset).toHaveBeenLastCalledWith(-360);
  expect(box).toEqual([0.2, 1.2]);
});
