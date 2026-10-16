import { describe, expect, it } from 'vitest';

import { decodeLegacyVtk, parseLegacyVtkText, readLocalVtkFiles, resolvePvtkPieces } from '@/components/simulation/viewer/localVtkFiles';

const polydata = `# vtk DataFile Version 3.0
triangle
ASCII
DATASET POLYDATA
POINTS 3 float
0 0 0 1 0 0 0 1 0
POLYGONS 1 4
3 0 1 2
POINT_DATA 3
SCALARS temperature float 1
LOOKUP_TABLE default
10 20 30
`;

const tetrahedron = `# vtk DataFile Version 3.0
tetra
ASCII
DATASET UNSTRUCTURED_GRID
POINTS 4 float
0 0 0 1 0 0 0 1 0 0 0 1
CELLS 1 5
4 0 1 2 3
CELL_TYPES 1
10
`;

function localFile(name: string, content: string): File {
  const file = new File([content], name);
  Object.defineProperty(file, 'text', { value: async () => content });
  Object.defineProperty(file, 'arrayBuffer', { value: async () => new TextEncoder().encode(content).buffer });
  return file;
}

describe('local legacy VTK loading', () => {
  it('extracts triangle geometry and point scalars', () => {
    const result = parseLegacyVtkText('triangle.vtk', polydata);
    expect(result.points).toHaveLength(9);
    expect(Array.from(result.polys)).toEqual([3, 0, 1, 2]);
    expect(result.scalarName).toBe('temperature');
    expect(Array.from(result.scalars ?? [])).toEqual([10, 20, 30]);
  });

  it('converts a tetrahedron into the four renderable surface faces', () => {
    const result = parseLegacyVtkText('tetra.vtk', tetrahedron);
    expect(result.polys).toHaveLength(16);
    expect(result.verts).toHaveLength(0);
  });

  it('reads every referenced PVTK piece in manifest order', async () => {
    const manifest = `<File version="pvtk-1.0" dataType="vtkPolyData" numberOfPieces="2"><Piece fileName="a.vtk"/><Piece fileName="b.vtk"/></File>`;
    const a = localFile('a.vtk', polydata);
    const b = localFile('b.vtk', polydata);
    expect(resolvePvtkPieces(manifest, 'scene.pvtk', [b, a])).toEqual([a, b]);
    const result = await readLocalVtkFiles([b, localFile('scene.pvtk', manifest), a]);
    expect(result.map(item => item.name)).toEqual(['a.vtk', 'b.vtk']);
  });

  it('reports a missing PVTK piece and rejects binary legacy data', () => {
    const manifest = `<File version="pvtk-1.0" dataType="vtkPolyData" numberOfPieces="1"><Piece fileName="missing.vtk"/></File>`;
    expect(() => resolvePvtkPieces(manifest, 'scene.pvtk', [])).toThrow('missing.vtk');
    expect(() => parseLegacyVtkText('binary.vtk', polydata.replace('ASCII', 'BINARY'))).toThrow('ASCII');
  });

  it('decodes big-endian binary points and cell topology', () => {
    const encoder = new TextEncoder();
    const chunks: Uint8Array[] = [];
    const addLine = (line: string) => chunks.push(encoder.encode(`${line}\n`));
    const addFloats = (values: number[]) => {
      const bytes = new Uint8Array(values.length * 4);
      const view = new DataView(bytes.buffer);
      values.forEach((value, index) => view.setFloat32(index * 4, value, false));
      chunks.push(bytes, encoder.encode('\n'));
    };
    const addInts = (values: number[]) => {
      const bytes = new Uint8Array(values.length * 4);
      const view = new DataView(bytes.buffer);
      values.forEach((value, index) => view.setInt32(index * 4, value, false));
      chunks.push(bytes, encoder.encode('\n'));
    };
    addLine('# vtk DataFile Version 3.0'); addLine('tetra'); addLine('BINARY');
    addLine('DATASET UNSTRUCTURED_GRID'); addLine('POINTS 4 float');
    addFloats([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1]);
    addLine('CELLS 1 5'); addInts([4, 0, 1, 2, 3]);
    addLine('CELL_TYPES 1'); addInts([10]);
    const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
    const geometry = parseLegacyVtkText('tetra.vtk', decodeLegacyVtk(bytes.buffer));
    expect(geometry.polys).toHaveLength(16);
  });
});
