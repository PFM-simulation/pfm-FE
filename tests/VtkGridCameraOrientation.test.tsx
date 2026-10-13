import { describe, expect, it } from 'vitest';
import vtkCamera from '@kitware/vtk.js/Rendering/Core/Camera';

import { buildCameraAxisOverlayVectors } from '@/components/simulation/viewer/vtkCameraAxes';
import {
  getVtkGridCameraPosition,
  type VtkGridViewPlane,
} from '@/components/simulation/viewer/vtkGridPlaceholder';

const VIEW_PLANES: Array<{
  plane: VtkGridViewPlane;
  horizontalAxis: 'X' | 'Y';
  verticalAxis: 'Y' | 'Z';
  horizontalIndex: number;
  verticalIndex: number;
  viewUp: [number, number, number];
}> = [
  { plane: 'xy', horizontalAxis: 'X', verticalAxis: 'Y', horizontalIndex: 0, verticalIndex: 1, viewUp: [0, 1, 0] },
  { plane: 'xz', horizontalAxis: 'X', verticalAxis: 'Z', horizontalIndex: 0, verticalIndex: 2, viewUp: [0, 0, 1] },
  { plane: 'yz', horizontalAxis: 'Y', verticalAxis: 'Z', horizontalIndex: 1, verticalIndex: 2, viewUp: [0, 0, 1] },
];

describe('VTK grid camera orientation', () => {
  it.each(VIEW_PLANES)('shows positive axes right and up in the $plane plane', ({
    plane,
    horizontalAxis,
    verticalAxis,
    horizontalIndex,
    verticalIndex,
    viewUp,
  }) => {
    const focalPoint: [number, number, number] = [5, 7, 11];
    const position = getVtkGridCameraPosition(focalPoint, 20, plane);
    const camera = vtkCamera.newInstance();
    camera.setFocalPoint(...focalPoint);
    camera.setPosition(...position);
    camera.setViewUp(...viewUp);
    camera.orthogonalizeViewUp();
    const viewMatrix = camera.getViewMatrix();
    const axes = buildCameraAxisOverlayVectors({ position, focalPoint, viewUp });

    expect(viewMatrix[horizontalIndex]).toBeGreaterThan(0.99);
    expect(viewMatrix[4 + verticalIndex]).toBeGreaterThan(0.99);
    expect(axes.find(axis => axis.axis === horizontalAxis)?.screenX).toBeGreaterThan(0.99);
    expect(axes.find(axis => axis.axis === verticalAxis)?.screenY).toBeGreaterThan(0.99);
    camera.delete();
  });
});
