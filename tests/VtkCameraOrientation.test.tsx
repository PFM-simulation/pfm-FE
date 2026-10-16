import { describe, expect, it } from 'vitest';

import { buildCameraAxisOverlayVectors } from '@/components/simulation/viewer/vtkCameraAxes';
import { getVtkGridViewAxes, getVtkGridViewCameraSide, type VtkGridViewPlane } from '@/components/simulation/viewer/vtkGridPlaceholder';

describe('canonical VTK camera orientation', () => {
  it.each([
    ['xy', 'X', 'Y'],
    ['xz', 'X', 'Z'],
    ['yz', 'Y', 'Z'],
  ] as const)('shows positive horizontal and vertical axes right and up in %s', (viewPlane, horizontalName, verticalName) => {
    const { normalAxis, verticalAxis } = getVtkGridViewAxes(viewPlane as VtkGridViewPlane);
    const position: [number, number, number] = [0, 0, 0];
    const viewUp: [number, number, number] = [0, 0, 0];
    position[normalAxis] = getVtkGridViewCameraSide(viewPlane);
    viewUp[verticalAxis] = 1;

    const axes = buildCameraAxisOverlayVectors({
      position,
      focalPoint: [0, 0, 0],
      viewUp,
    });

    expect(axes.find(axis => axis.axis === horizontalName)?.screenX).toBeCloseTo(1);
    expect(axes.find(axis => axis.axis === verticalName)?.screenY).toBeCloseTo(1);
  });
});
