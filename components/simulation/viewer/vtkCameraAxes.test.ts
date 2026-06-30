import { describe, expect, it } from 'vitest';

import { buildCameraAxisOverlayVectors } from './vtkCameraAxes';

describe('buildCameraAxisOverlayVectors', () => {
  it('projects x to the right and z upward in the default x-z top view', () => {
    const axes = buildCameraAxisOverlayVectors({
      position: [0, 10, 0],
      focalPoint: [0, 0, 0],
      viewUp: [0, 0, 1],
    });
    const xAxis = axes.find(axis => axis.axis === 'X');
    const yAxis = axes.find(axis => axis.axis === 'Y');
    const zAxis = axes.find(axis => axis.axis === 'Z');

    expect(xAxis?.screenX).toBeGreaterThan(0.99);
    expect(Math.abs(xAxis?.screenY ?? 1)).toBeLessThan(0.01);
    expect(zAxis?.screenY).toBeGreaterThan(0.99);
    expect(Math.abs(zAxis?.screenX ?? 1)).toBeLessThan(0.01);
    expect(yAxis?.projectionLength).toBeLessThan(0.01);
    expect(yAxis?.depth).toBeLessThan(-0.99);
  });

  it('projects y upward and x leftward when the camera looks from the positive z direction', () => {
    const axes = buildCameraAxisOverlayVectors({
      position: [0, 0, 10],
      focalPoint: [0, 0, 0],
      viewUp: [0, 1, 0],
    });
    const xAxis = axes.find(axis => axis.axis === 'X');
    const yAxis = axes.find(axis => axis.axis === 'Y');
    const zAxis = axes.find(axis => axis.axis === 'Z');

    expect(xAxis?.screenX).toBeLessThan(-0.99);
    expect(yAxis?.screenY).toBeGreaterThan(0.99);
    expect(zAxis?.projectionLength).toBeLessThan(0.01);
  });
});
