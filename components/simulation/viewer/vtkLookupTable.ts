import { ColorSpace } from '@kitware/vtk.js/Rendering/Core/ColorTransferFunction/Constants';

import type { VtkColorMapDefinition } from './vtkColorMaps';

export interface VtkColorTransferFunctionInstance {
  addRGBPoint: (x: number, red: number, green: number, blue: number) => number;
  removeAllPoints: () => void;
  setColorSpace: (colorSpace: ColorSpace) => void;
  delete?: () => void;
  isDeleted?: () => boolean;
}

/**
 * Keep one transfer function for the scene: the scalar-bar mapper retains it
 * between buildPass and opaquePass. Replacing and deleting it before opaquePass
 * leaves that mapper pointing at a deleted VTK instance.
 */
export function updateVtkLookupTable<T extends VtkColorTransferFunctionInstance>(
  factory: { newInstance: () => T },
  currentLookupTable: T | null,
  colorMap: VtkColorMapDefinition,
  scalarRange: [number, number],
): T {
  const lookupTable = currentLookupTable ?? factory.newInstance();
  lookupTable.removeAllPoints();
  lookupTable.setColorSpace(colorMap.colorSpace === 'lab' ? ColorSpace.LAB : ColorSpace.RGB);
  const [min, max] = scalarRange;
  const scalarSpan = max - min;

  colorMap.stops.forEach(stop => {
    const scalarValue = min + scalarSpan * stop.position;
    lookupTable.addRGBPoint(scalarValue, stop.rgb[0], stop.rgb[1], stop.rgb[2]);
  });

  return lookupTable;
}
