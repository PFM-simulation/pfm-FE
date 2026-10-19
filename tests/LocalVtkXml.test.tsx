import { describe, expect, it } from 'vitest';
import { parseLocalVtr, resolvePvtrPieces } from '@/components/simulation/viewer/localVtkXml';
import { createLocalVtkSeries, readLocalVtkFrame, localVtkFieldValues } from '@/components/simulation/viewer/localVtkSeries';

function file(name: string, content: string, path?: string): File {
  const value = new File([content], name);
  Object.defineProperties(value, {
    text: { value: async () => content },
    arrayBuffer: { value: async () => new TextEncoder().encode(content).buffer },
    ...(path ? { webkitRelativePath: { value: path } } : {}),
  });
  return value;
}

export const knownVtr = `<?xml version="1.0"?>
<VTKFile type="RectilinearGrid" version="0.1" byte_order="LittleEndian">
<RectilinearGrid WholeExtent="0 2 0 0 0 1">
<FieldData><DataArray Name="TimeValue" type="Float64" format="ascii" NumberOfTuples="1">0.125</DataArray></FieldData>
<Piece Extent="0 2 0 0 0 1">
<PointData Scalars="SI"><DataArray Name="SI" type="Float64" format="ascii">0.123456789012345 2 3 4 5 6</DataArray>
<DataArray Name="flow" type="Float64" NumberOfComponents="3" format="ascii">1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18</DataArray></PointData>
<CellData><DataArray Name="SI" type="Float64" format="ascii">0.25 0.75</DataArray></CellData>
<Coordinates><DataArray type="Float64" format="ascii">0 1 3</DataArray><DataArray type="Float64" format="ascii">0</DataArray><DataArray type="Float64" format="ascii">0 2</DataArray></Coordinates>
</Piece></RectilinearGrid></VTKFile>`;

const pvtr = (reference = 'parts/a.vtr') => `<VTKFile type="PRectilinearGrid" version="0.1" byte_order="LittleEndian"><PRectilinearGrid WholeExtent="0 2 0 0 0 1" GhostLevel="0"><PPointData><PDataArray Name="SI" type="Float64"/><PDataArray Name="flow" type="Float64" NumberOfComponents="3"/></PPointData><PCellData><PDataArray Name="SI" type="Float64"/></PCellData><PCoordinates><PDataArray type="Float64"/><PDataArray type="Float64"/><PDataArray type="Float64"/></PCoordinates><Piece Extent="0 2 0 0 0 1" Source="${reference}"/></PRectilinearGrid></VTKFile>`;

describe('local XML rectilinear results', () => {
  it('retains nonuniform coordinates, point/cell identity, vector components and original precision', () => {
    const result = parseLocalVtr('known.vtr', knownVtr)[0];
    expect(Array.from(result.points)).toEqual([0,0,0,1,0,0,3,0,0,0,0,2,1,0,2,3,0,2]);
    expect(result.physicalTime).toBe(0.125);
    expect(result.fields[0].values[0]).toBe(0.123456789012345);
    expect(Array.from(localVtkFieldValues(result, '["cell","SI"]', 0)!.values)).toEqual([0.25,0.75]);
    expect(Array.from(localVtkFieldValues(result, '["point","flow"]', 2)!.values)).toEqual([3,6,9,12,15,18]);
  });

  it('uses explicit file time only and keeps naturally ordered separate XML frames', async () => {
    const missingTime = knownVtr.replace(/<FieldData>[\s\S]*?<\/FieldData>/, '');
    expect(parseLocalVtr('frame99.vtr', missingTime)[0].physicalTime).toBeNull();
    const series = await createLocalVtkSeries([file('frame10.vtr', knownVtr), file('frame2.vtr', missingTime)]);
    expect(series.frames.map(frame => frame.name)).toEqual(['frame2.vtr','frame10.vtr']);
    expect((await readLocalVtkFrame(series.frames[0]))[0].physicalTime).toBeNull();
  });

  it('resolves XML parallel references without mixing referenced pieces into the time series', async () => {
    const piece = file('a.vtr', knownVtr, 'run/parts/a.vtr');
    const root = file('frame.pvtr', pvtr(), 'run/frame.pvtr');
    expect(resolvePvtrPieces(pvtr(), 'run/frame.pvtr', [piece])).toEqual([piece]);
    const series = await createLocalVtkSeries([piece, root]);
    expect(series.frames).toHaveLength(1);
    expect(series.frames[0].files).toEqual([root,piece]);
    expect((await readLocalVtkFrame(series.frames[0]))[0].scalarName).toBe('SI');
  });

  it('accepts the actual Lab writer DataArray declaration in a parallel header', async () => {
    const series = await createLocalVtkSeries([file('a.vtr', knownVtr, 'parts/a.vtr'), file('frame.pvtr', pvtr().replaceAll('PDataArray', 'DataArray'))]);
    expect((await readLocalVtkFrame(series.frames[0]))[0].fields[0].values[0]).toBe(0.123456789012345);
  });

  it('keeps hidden or duplicate ghost points out of a plausible local preview', () => {
    const ghost = '<DataArray Name="vtkGhostType" type="UInt8" format="ascii">0 0 0 0 0 2</DataArray>';
    expect(() => parseLocalVtr('ghost.vtr', knownVtr.replace('</PointData>', ghost + '</PointData>'))).toThrow('ghost');
    expect(parseLocalVtr('ghost.vtr', knownVtr.replace('</PointData>', ghost.replace('0 2<', '0 0<') + '</PointData>'))).toHaveLength(1);
  });

  it.each(['../outside.vtr','https://example.com/a.vtr','/a.vtr','parts/A.vtr'])('rejects unresolved or external reference %s', reference => {
    expect(() => resolvePvtrPieces(pvtr(reference), 'frame.pvtr', [file('a.vtr', knownVtr, 'parts/a.vtr')])).toThrow();
  });

  it('rejects a valid piece whose extent differs from its parallel declaration', async () => {
    const series = await createLocalVtkSeries([
      file('a.vtr', knownVtr, 'parts/a.vtr'),
      file('frame.pvtr', pvtr().replace('Piece Extent="0 2', 'Piece Extent="1 2')),
    ]);
    await expect(readLocalVtkFrame(series.frames[0])).rejects.toThrow('Extent');
  });

  it.each([
    knownVtr.replace('0.25 0.75','0.25'),
    knownVtr.replace('0 1 3</DataArray>','0 3 1</DataArray>'),
    knownVtr.replace('0 2 0 0 0 1','0 2000000 0 0 0 1'),
    knownVtr.replace('0.123456789012345','NaN'),
    knownVtr.replace('NumberOfComponents="3"','NumberOfComponents="2"'),
    knownVtr.replace('<VTKFile','<!DOCTYPE VTKFile [<!ENTITY leak SYSTEM "file:///etc/passwd">]><VTKFile'),
    knownVtr.replace('format="ascii"','format="appended"'),
    knownVtr.replace('Name="flow"','Name="SI"'),
  ])('rejects ambiguous or malformed arrays before publishing a plausible frame', xml => {
    expect(() => parseLocalVtr('invalid.vtr', xml)).toThrow();
  });
});
