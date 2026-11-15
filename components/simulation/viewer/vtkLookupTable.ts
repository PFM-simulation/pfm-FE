import { ColorSpace } from '@kitware/vtk.js/Rendering/Core/ColorTransferFunction/Constants';

import type { VtkColorMapDefinition } from './vtkColorMaps';
import { interfaceIdColor } from './vtkInterfaceOverlay';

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

/** Match the existing interface overlay's fixed ID palette without rescaling colors per frame. */
export function updateVtkPhaseIdLookupTable<T extends VtkColorTransferFunctionInstance>(
  factory: { newInstance: () => T },
  currentLookupTable: T | null,
  scalarRange: [number, number],
  values: ArrayLike<number>,
): T {
  const lookupTable = currentLookupTable ?? factory.newInstance();
  lookupTable.removeAllPoints();
  lookupTable.setColorSpace(ColorSpace.RGB);

  const ids = new Set<number>([scalarRange[0], scalarRange[1]]);
  if (scalarRange[1] - scalarRange[0] <= 256) {
    for (let id = scalarRange[0]; id <= scalarRange[1]; id += 1) ids.add(id);
  } else {
    for (let index = 0; index < values.length; index += 1) {
      const id = values[index];
      if (Number.isInteger(id) && id >= scalarRange[0] && id <= scalarRange[1]) ids.add(id);
    }
  }

  [...ids].sort((left, right) => left - right).forEach(id => {
    const [red, green, blue] = interfaceIdColor(id);
    lookupTable.addRGBPoint(id, red / 255, green / 255, blue / 255);
  });
  return lookupTable;
}
