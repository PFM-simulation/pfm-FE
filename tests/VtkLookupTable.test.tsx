import vtkDataArray from '@kitware/vtk.js/Common/Core/DataArray';
import vtkPolyData from '@kitware/vtk.js/Common/DataModel/PolyData';
import vtkColorTransferFunction from '@kitware/vtk.js/Rendering/Core/ColorTransferFunction';
import { ColorSpace } from '@kitware/vtk.js/Rendering/Core/ColorTransferFunction/Constants';
import vtkMapper from '@kitware/vtk.js/Rendering/Core/Mapper';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { DEFAULT_VTK_COLOR_MAP_ID, getColorMapTemplate, getVtkPhaseIdDisplayRange, getVtkPhaseIdLegendTicks, isVtkPhaseIdField } from '@/components/simulation/viewer/vtkColorMaps';
import { interfaceIdColor } from '@/components/simulation/viewer/vtkInterfaceOverlay';
import { updateVtkLookupTable, updateVtkPhaseIdLookupTable } from '@/components/simulation/viewer/vtkLookupTable';

const resources: Array<{ delete: () => void }> = [];

afterEach(() => {
  while (resources.length) resources.pop()?.delete();
  vi.restoreAllMocks();
});

describe('VTK lookup table lifetime', () => {
  it('keeps phase legend ticks 0.2 apart even when the phase range exceeds 20', () => {
    const ticks = getVtkPhaseIdLegendTicks([1, 22]);
    expect(ticks).toHaveLength(106);
    expect(ticks[0]).toEqual({ position: 0, value: 1, valueLabel: '1' });
    expect(ticks.at(-1)).toEqual({ position: 1, value: 22, valueLabel: '22' });
    ticks.slice(1).forEach((tick, index) => {
      expect(tick.value - ticks[index].value).toBeCloseTo(0.2);
      expect(Number(tick.valueLabel)).toBe(tick.value);
    });
  });

  it('keeps each phase ID color fixed when the next frame loses a lower phase', () => {
    expect(isVtkPhaseIdField('iPH1')).toBe(true);
    expect(isVtkPhaseIdField('iP1')).toBe(true);
    expect(isVtkPhaseIdField('rP2')).toBe(false);

    const firstRange = getVtkPhaseIdDisplayRange([1, 3]);
    const lastRange = getVtkPhaseIdDisplayRange([2, 3]);
    expect(firstRange).toEqual([1, 3]);
    expect(lastRange).toEqual([1, 3]);
    expect(getVtkPhaseIdLegendTicks(lastRange).map(tick => tick.value)).toEqual([
      1, 1.2, 1.4, 1.6, 1.8, 2, 2.2, 2.4, 2.6, 2.8, 3,
    ]);

    const lookupTable = updateVtkPhaseIdLookupTable(vtkColorTransferFunction, null, firstRange!, new Float32Array([1, 2, 3]));
    resources.push(lookupTable);
    const firstColor: number[] = [];
    lookupTable.getColor(2, firstColor);
    updateVtkPhaseIdLookupTable(vtkColorTransferFunction, lookupTable, lastRange!, new Float32Array([2, 3]));
    const lastColor: number[] = [];
    lookupTable.getColor(2, lastColor);
    expect(lastColor).toEqual(firstColor);
    interfaceIdColor(2).forEach((channel, index) => expect(lastColor[index]).toBeCloseTo(channel / 255));
    expect(lookupTable.getRange()).toEqual([1, 3]);

    const expandedRange = getVtkPhaseIdDisplayRange([3, 4]);
    updateVtkPhaseIdLookupTable(vtkColorTransferFunction, lookupTable, expandedRange!, new Float32Array([3, 4]));
    const expandedColor: number[] = [];
    lookupTable.getColor(2, expandedColor);
    expect(expandedColor).toEqual(firstColor);
    expect(lookupTable.getRange()).toEqual([1, 4]);

    updateVtkLookupTable(vtkColorTransferFunction, lookupTable, getColorMapTemplate('fast'), [0, 1]);
    expect(lookupTable.getRange()).toEqual([0, 1]);
    expect(lookupTable.getSize()).toBe(getColorMapTemplate('fast').stops.length);
  });

  it('uses ParaView 6.2 Fast points and Lab interpolation as the default', () => {
    const fast = getColorMapTemplate(DEFAULT_VTK_COLOR_MAP_ID);
    expect(fast.id).toBe('fast');
    expect(fast.stops.map(stop => stop.position)).toEqual([
      0, 0.17159223942480895, 0.2984914818394138, 0.4321287371255907,
      0.5, 0.5882260353170073, 0.7061412605695164, 0.8476395308725272, 1,
    ]);
    expect(fast.stops[0].rgb).toEqual([0.05639999999999999, 0.05639999999999999, 0.47]);
    expect(fast.stops[4].rgb).toEqual([0.8994959551205902, 0.944646394975174, 0.7686567142818399]);
    expect(fast.stops[8].rgb).toEqual([0.59, 0.07670000000000013, 0.11947499999999994]);

    const lookupTable = updateVtkLookupTable(vtkColorTransferFunction, null, fast, [10, 40]);
    resources.push(lookupTable);
    expect(lookupTable.getColorSpace()).toBe(ColorSpace.LAB);
    expect(lookupTable.getRange()).toEqual([10, 40]);
    expect(lookupTable.getSize()).toBe(9);

    const color: number[] = [];
    lookupTable.getColor(25, color);
    fast.stops[4].rgb.forEach((channel, index) => expect(color[index]).toBeCloseTo(channel));

    updateVtkLookupTable(vtkColorTransferFunction, lookupTable, getColorMapTemplate('dark-linear'), [0, 1]);
    expect(lookupTable.getColorSpace()).toBe(ColorSpace.RGB);
  });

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
