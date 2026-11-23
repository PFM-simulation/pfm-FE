import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ResultFieldTimestepContentResponse } from '@/lib/api/results';
import { buildRectilinearPointCloud } from '@/components/simulation/viewer/vtkRectilinearPointCloud';
import { captureResultRenderedFrame } from '@/components/simulation/viewer/resultRenderedFrame';

const array = (name: string, values: string, components = 1) =>
  `<DataArray Name="${name}" type="Float64" NumberOfComponents="${components}" format="ascii">${values}</DataArray>`;
const grid = (point = array('SI', '1 2 3 4'), cell = array('TEMP', '900'), time = '') =>
  `<VTKFile type="RectilinearGrid"><RectilinearGrid WholeExtent="0 1 0 1 0 0">${time}<Piece Extent="0 1 0 1 0 0"><PointData>${point}</PointData><CellData>${cell}</CellData><Coordinates>${array('x', '0 1')}${array('y', '0 1')}${array('z', '0')}</Coordinates></Piece></RectilinearGrid></VTKFile>`;
const timeData = (value: number) => `<FieldData>${array('TimeValue', String(value))}</FieldData>`;
function response(field: string, content = grid()): ResultFieldTimestepContentResponse {
  return { field, timestep: 0, physical_time: null, physical_time_unit: null, content_version: 'a'.repeat(64),
    filename: 'frame.vtr', content, content_encoding: 'utf-8', media_type: 'application/xml', size_bytes: content.length,
    piece_files: [], total_piece_files: 0 };
}
function parallel(contents: string[], field = 'SI'): ResultFieldTimestepContentResponse {
  return { ...response(field, '<VTKFile type="PRectilinearGrid"><PRectilinearGrid/></VTKFile>'),
    filename: 'frame.pvtr', total_piece_files: contents.length,
    piece_files: contents.map((content, index) => ({ filename: `part${index}.vtr`, file_role: 'vtr_piece', content,
      content_encoding: 'utf-8', media_type: 'application/xml', size_bytes: content.length })) };
}

describe.each(['browser', 'worker'])('%s XML parser', mode => {
  beforeEach(() => { if (mode === 'worker') vi.stubGlobal('DOMParser', undefined); });
  afterEach(() => vi.unstubAllGlobals());
describe('requested field identity in stored original results', () => {
  it.each([
    ['SI', 'point', [1, 2, 3, 4], [1, 4]],
    ['TEMP', 'cell', [900], [900, 900]],
  ] as const)('renders %s at its original association when both sections exist', (field, association, values, range) => {
    const source = response(field);
    const model = buildRectilinearPointCloud(source);
    expect(model.scalarName).toBe(field);
    expect(model.dataMode).toBe(association);
    expect(Array.from(model.scalars!)).toEqual(values);
    expect(model.scalarRange).toEqual(range);
    expect(captureResultRenderedFrame('result', field, source, model)?.arrayAssociation).toBe(association);
  });

  it('keeps the first explicitly displayed vector component and same-association supplemental fields', () => {
    const model = buildRectilinearPointCloud(response('flow', grid(array('SI', '1 2 3 4') + array('flow', '1 10 100 2 20 200 3 30 300 4 40 400', 3))));
    expect(model.scalarName).toBe('flow');
    expect(Array.from(model.scalars!)).toEqual([1, 2, 3, 4]);
    expect(model.scalarArrays.map(field => field.name)).toEqual(['SI', 'flow']);
  });

  it('asks for an unambiguous field when its name occurs at both associations', () => {
    expect(() => buildRectilinearPointCloud(response('SI', grid(undefined, array('SI', '900'))))).toThrow(/point.*cell|PointData.*CellData/);
  });

  it('rejects duplicate declarations at the same association', () => {
    expect(() => buildRectilinearPointCloud(response('SI', grid(array('SI', '1 2 3 4') + array('SI', '5 6 7 8'))))).toThrow();
  });

  it('never substitutes another field for a missing requested field', () => {
    expect(() => buildRectilinearPointCloud(response('MISSING'))).toThrow();
  });

  it('rejects an incomplete selected array instead of rendering an unrelated one', () => {
    expect(() => buildRectilinearPointCloud(response('SI', grid(array('SI', '1 2 3') + array('OTHER', '5 6 7 8'))))).toThrow();
  });

  it('requires the requested field in every piece', () => {
    expect(() => buildRectilinearPointCloud(parallel([grid(), grid(array('OTHER', '5 6 7 8'))]))).toThrow();
  });

  it('requires the same association across pieces', () => {
    expect(() => buildRectilinearPointCloud(parallel([grid(), grid(array('OTHER', '5 6 7 8'), array('SI', '900'))]))).toThrow();
  });
});

describe('authoritative result time metadata', () => {
  it('keeps API null when uploaded pieces have conflicting TimeValue metadata', () => {
    const model = buildRectilinearPointCloud(parallel([grid(undefined, undefined, timeData(1)), grid(undefined, undefined, timeData(2))]));
    expect(model.physicalTime).toBeNull();
  });

  it('keeps API null even if one original declares a time with unknown provenance', () => {
    expect(buildRectilinearPointCloud(response('SI', grid(undefined, undefined, timeData(2)))).physicalTime).toBeNull();
  });

  it('uses the API value and unit without inferring them from XML', () => {
    const source = { ...response('SI', grid(undefined, undefined, timeData(2))), physical_time: 10, physical_time_unit: 'ms' as const };
    expect(buildRectilinearPointCloud(source).physicalTime).toEqual({ value: 10, unit: 'ms', source: 'backend', rawName: 'physical_time' });
  });

  it('retains raw-time fallback only for legacy responses without the API time property', () => {
    const source = response('SI', grid(undefined, undefined, timeData(2)));
    Reflect.deleteProperty(source, 'physical_time');
    expect(buildRectilinearPointCloud(source).physicalTime).toEqual({ value: 2, unit: null, source: 'field-data', rawName: 'TimeValue' });
  });
});

describe('stored-result ghost visibility', () => {
  const ghost = (values: string) => `<DataArray Name="vtkGhostType" type="UInt8" format="ascii">${values}</DataArray>`;

  it.each([1, 2])('requires supported ghost geometry before displaying flag %s', flag => {
    expect(() => buildRectilinearPointCloud(response('SI', grid(array('SI', '1 2 3 999') + ghost(`0 0 0 ${flag}`))))).toThrow(/ghost/i);
  });

  it('rejects hidden cell flags even when the selected field is point data', () => {
    expect(() => buildRectilinearPointCloud(response('SI', grid(undefined, array('TEMP', '900') + ghost('32'))))).toThrow(/ghost/i);
  });

  it('retains arrays whose ghost flags are all zero', () => {
    const model = buildRectilinearPointCloud(response('SI', grid(array('SI', '1 2 3 4') + ghost('0 0 0 0'), array('TEMP', '900') + ghost('0'))));
    expect(Array.from(model.scalars!)).toEqual([1, 2, 3, 4]);
  });

  it('rejects incomplete or incorrectly typed ghost metadata', () => {
    expect(() => buildRectilinearPointCloud(response('SI', grid(array('SI', '1 2 3 4') + ghost('0 0 0'))))).toThrow(/ghost/i);
    expect(() => buildRectilinearPointCloud(response('SI', grid(array('SI', '1 2 3 4') + array('vtkGhostType', '0 0 0 0'))))).toThrow(/ghost/i);
  });
});

});
