import vtkDataArray from '@kitware/vtk.js/Common/Core/DataArray';
import vtkPolyData from '@kitware/vtk.js/Common/DataModel/PolyData';
import vtkColorTransferFunction from '@kitware/vtk.js/Rendering/Core/ColorTransferFunction';
import vtkMapper from '@kitware/vtk.js/Rendering/Core/Mapper';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { getColorMapTemplate } from '@/components/simulation/viewer/vtkColorMaps';
import { updateVtkLookupTable } from '@/components/simulation/viewer/vtkLookupTable';

const resources: Array<{ delete: () => void }> = [];

afterEach(() => {
  while (resources.length) resources.pop()?.delete();
  vi.restoreAllMocks();
});

describe('VTK lookup table lifetime', () => {
  it('keeps scalar texture mapping usable across manual and automatic range changes', () => {
    const colorMap = getColorMapTemplate('dark-linear');
    const factory = {
      newInstance: vi.fn(() => {
        const lookupTable = vtkColorTransferFunction.newInstance();
        resources.push(lookupTable);
        return lookupTable;
      }),
    };
    let lookupTable = updateVtkLookupTable(factory, null, colorMap, [0, 1]);
    const scalars = vtkDataArray.newInstance({
      name: 'Phase',
      values: new Float32Array([0, 0.5, 1]),
      numberOfComponents: 1,
    });
    const polyData = vtkPolyData.newInstance();
    polyData.getPointData().setScalars(scalars);
    const legendMapper = vtkMapper.newInstance();
    resources.push(scalars, polyData, legendMapper);
    legendMapper.setInputData(polyData);
    legendMapper.setInterpolateScalarsBeforeMapping(true);
    legendMapper.setUseLookupTableScalarRange(true);
    legendMapper.setLookupTable(lookupTable);
    legendMapper.mapScalars(polyData, 1);

    // The scalar-bar mapper still holds its previous reference during WebGPU buildPass;
    // its lookup-table setter only runs later, in opaquePass.
    const ranges: Array<[number, number]> = [[0.2, 0.8], [0, 1], [-2, 2], [0.1, 0.9], [0, 1]];
    for (const range of ranges) {
      lookupTable = updateVtkLookupTable(factory, lookupTable, colorMap, range);
      scalars.modified();
      expect(() => legendMapper.mapScalars(polyData, 1)).not.toThrow();
      expect(legendMapper.getLookupTable().getRange()).toEqual(range);
      expect(legendMapper.getLookupTable().isDeleted()).toBe(false);
      expect(legendMapper.getColorTextureMap()).toBeTruthy();
    }

    expect(factory.newInstance).toHaveBeenCalledTimes(1);
  });

  it('replaces color stops without retaining the previous manual range or palette', () => {
    const lookupTable = vtkColorTransferFunction.newInstance();
    resources.push(lookupTable);
    updateVtkLookupTable(vtkColorTransferFunction, lookupTable, getColorMapTemplate('dark-linear'), [20, 80]);
    const colorMap = getColorMapTemplate('cool-warm');
    updateVtkLookupTable(vtkColorTransferFunction, lookupTable, colorMap, [0, 100]);

    expect(lookupTable.getRange()).toEqual([0, 100]);
    expect(lookupTable.getSize()).toBe(colorMap.stops.length);
    for (const stop of colorMap.stops) {
      const color: number[] = [];
      lookupTable.getColor(stop.position * 100, color);
      stop.rgb.forEach((channel, index) => expect(color[index]).toBeCloseTo(channel));
    }
  });
});
