import { describe, expect, it } from 'vitest';
import { parseLegacyVtkText, resolvePvtkPieces } from '@/components/simulation/viewer/localVtkFiles';
import { commonLocalVtkFields, createLocalVtkSeries, localVtkFieldKey, localVtkFieldValues } from '@/components/simulation/viewer/localVtkSeries';

export function file(name: string, text: string, path?: string): File {
  const value = new File([text], name);
  Object.defineProperties(value, {
    text: { value: async () => text },
    arrayBuffer: { value: async () => new TextEncoder().encode(text).buffer },
    ...(path ? { webkitRelativePath: { value: path } } : {}),
  });
  return value;
}
const header = '# vtk DataFile Version 3.0\nknown field values\nASCII\n';
const points = 'POINTS 4 double\n0 0 0 1 0 0 0 1 0 0 0 1\n';
const tetra = header + 'DATASET UNSTRUCTURED_GRID\n' + points + 'CELLS 1 5\n4 0 1 2 3\nCELL_TYPES 1\n10\n';
const manifest = (names: string[]) => '<File version="pvtk-1.0" numberOfPieces="' + names.length + '">' + names.map(name => '<Piece fileName="' + name + '"/>').join('') + '</File>';

describe('local VTK scientific field fidelity', () => {
  it('keeps point and cell fields of the same name separate and maps a tetrahedral cell onto its four faces', () => {
    const geometry = parseLegacyVtkText('tetra.vtk', tetra + 'POINT_DATA 4\nSCALARS phase double\nLOOKUP_TABLE default\n0 0.25 0.5 1\nVECTORS flow double\n1 2 3 4 5 6 7 8 9 10 11 12\nCELL_DATA 1\nSCALARS phase double\nLOOKUP_TABLE default\n42\n');
    expect(geometry.fields.map(f => [f.name, f.association, f.components])).toEqual([['phase', 'point', 1], ['flow', 'point', 3], ['phase', 'cell', 1]]);
    expect(Array.from(localVtkFieldValues(geometry, '["cell","phase"]', 0)!.values)).toEqual([42, 42, 42, 42]);
    expect(Array.from(localVtkFieldValues(geometry, '["point","flow"]', 2)!.values)).toEqual([3, 6, 9, 12]);
  });

  it.each([[3, 2, 1], [3, 1, 2], [1, 3, 2]])('retains cell identity on a %j plane', (...dimensions) => {
    const geometry = parseLegacyVtkText('plane.vtk', header + 'DATASET STRUCTURED_POINTS\nDIMENSIONS ' + dimensions.join(' ') + '\nORIGIN 0 0 0\nSPACING 1 1 1\nCELL_DATA 2\nSCALARS phase float\nLOOKUP_TABLE default\n10 20\n');
    expect(geometry.polys).toHaveLength(10);
    expect(Array.from(geometry.cellSourceIds)).toEqual([0, 1]);
    expect(Array.from(localVtkFieldValues(geometry, '["cell","phase"]', 0)!.values)).toEqual([10, 20]);
  });

  it('keeps polydata cell order across vertices, lines, polygons and strips', () => {
    const geometry = parseLegacyVtkText('mixed.vtk', header + 'DATASET POLYDATA\n' + points + 'POLYGONS 1 4\n3 0 1 2\nTRIANGLE_STRIPS 1 5\n4 0 1 2 3\nLINES 1 3\n2 0 1\nVERTICES 1 2\n1 3\nCELL_DATA 4\nSCALARS id int\nLOOKUP_TABLE default\n10 20 30 40\n');
    expect(Array.from(geometry.cellSourceIds)).toEqual([0, 1, 2, 3, 3]);
    expect(Array.from(localVtkFieldValues(geometry, '["cell","id"]', 0)!.values)).toEqual([10, 20, 30, 40, 40]);
  });

  it('uses only explicit dataset time metadata and preserves double precision', () => {
    const geometry = parseLegacyVtkText('frame_100.vtk', tetra.replace(points, 'FIELD metadata 1\nTIME 1 1 double\n0.125\n' + points) + 'POINT_DATA 4\nFIELD arrays 1\nconcentration 1 4 double\n0.123456789012345 0 0 0\n');
    expect(geometry.physicalTime).toBe(0.125);
    expect(geometry.fields[0].values[0]).toBe(0.123456789012345);
    expect(parseLegacyVtkText('frame_100.vtk', tetra).physicalTime).toBeNull();
  });

  it.each([
    tetra + 'POINT_DATA 3\nSCALARS bad float\nLOOKUP_TABLE default\n1 2 3\n',
    tetra + 'CELL_DATA 2\nSCALARS bad float\nLOOKUP_TABLE default\n1 2\n',
    tetra.replace('CELLS 1 5', 'CELLS 1 6'),
    tetra.replace('4 0 1 2 3', '4 0 1 2 9'),
    tetra + 'POINT_DATA 4\nSCALARS bad float\nLOOKUP_TABLE default\n1 NaN 3 4\n',
    tetra.replace('CELLS 1 5\n4 0 1 2 3', 'CELLS 1 6\n5 0 1 2 3 0'),
  ])('rejects inconsistent data instead of rendering plausible but incorrect values', text => {
    expect(() => parseLegacyVtkText('invalid.vtk', text)).toThrow();
  });

  it('offers only fields available with matching association and components in all pieces', () => {
    const a = parseLegacyVtkText('a.vtk', tetra + 'POINT_DATA 4\nSCALARS shared float\nLOOKUP_TABLE default\n1 2 3 4\n');
    const b = parseLegacyVtkText('b.vtk', tetra);
    expect(commonLocalVtkFields([a, b])).toEqual([]);
    expect(localVtkFieldKey(a.fields[0])).toBe('["point","shared"]');
  });
});

describe('local VTK series and parallel pieces', () => {
  it('naturally orders frames while combining raw pieces only on explicit selection', async () => {
    const files = [file('frame10.vtk', tetra), file('frame2.vtk', tetra)];
    expect((await createLocalVtkSeries(files)).frames.map(f => f.name)).toEqual(['frame2.vtk', 'frame10.vtk']);
    expect((await createLocalVtkSeries(files, true)).frames).toHaveLength(1);
  });

  it('builds a separate frame per PVTK with the correctly scoped piece paths', async () => {
    const a = file('piece.vtk', tetra, 'run/a/piece.vtk');
    const b = file('piece.vtk', tetra, 'run/b/piece.vtk');
    const frames = (await createLocalVtkSeries([b, file('step2.pvtk', manifest(['b/piece.vtk']), 'run/step2.pvtk'), a, file('step1.pvtk', manifest(['a/piece.vtk']), 'run/step1.pvtk')])).frames;
    expect(frames.map(f => f.files[1])).toEqual([a, b]);
  });

  it('rejects duplicate paths, missing pieces, path escapes, remote sources and case mismatches', async () => {
    await expect(createLocalVtkSeries([file('a.vtk', tetra), file('a.vtk', tetra)])).rejects.toThrow('중복');
    for (const reference of ['../a.vtk', 'https://example.com/a.vtk', '/a.vtk', 'A.vtk']) {
      expect(() => resolvePvtkPieces(manifest([reference]), 'frame.pvtk', [file('a.vtk', tetra)])).toThrow();
    }
    await expect(createLocalVtkSeries([file('frame.pvtk', manifest(['missing.vtk']))])).rejects.toThrow('missing.vtk');
  });

  it('rejects oversized frames before file reads', async () => {
    const huge = file('huge.vtk', tetra);
    Object.defineProperty(huge, 'size', { value: 129 * 1024 * 1024 });
    await expect(createLocalVtkSeries([huge])).rejects.toThrow('128 MiB');
  });
});
