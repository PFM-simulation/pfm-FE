import { describe, expect, it } from 'vitest';
import { deflateSync } from 'node:zlib';

import type { ResultFieldTimestepContentResponse } from '@/lib/api/results';
import { buildRectilinearPointCloud } from './vtkRectilinearPointCloud';

function createResponse(content: string, field = 'SI'): ResultFieldTimestepContentResponse {
  return {
    field,
    timestep: 7,
    filename: `${field}.vtr`,
    content,
    content_encoding: 'utf-8',
    media_type: 'application/xml',
    size_bytes: content.length,
    piece_files: [],
    total_piece_files: 0,
    physical_time: null,
  };
}

function encodeInlineBinary(values: number[], compressed = false): string {
  const typedValues = Float32Array.from(values);
  const payload = Buffer.from(typedValues.buffer);

  if (!compressed) {
    const header = Buffer.alloc(Uint32Array.BYTES_PER_ELEMENT);
    header.writeUInt32LE(payload.byteLength);
    return Buffer.concat([header, payload]).toString('base64');
  }

  const compressedPayload = deflateSync(payload);
  const header = Buffer.alloc(Uint32Array.BYTES_PER_ELEMENT * 4);
  header.writeUInt32LE(1, 0);
  header.writeUInt32LE(payload.byteLength, 4);
  header.writeUInt32LE(payload.byteLength, 8);
  header.writeUInt32LE(compressedPayload.byteLength, 12);
  return Buffer.concat([header, compressedPayload]).toString('base64');
}

describe('buildRectilinearPointCloud', () => {
  it('keeps grid indices, bounds, and all point scalar arrays for analysis', () => {
    const content = `
      <VTKFile type="RectilinearGrid">
        <FieldData>
          <DataArray type="Float64" Name="physical_time_ns" format="ascii">2500</DataArray>
        </FieldData>
        <RectilinearGrid WholeExtent="0 1 0 0 0 1">
          <Piece Extent="0 1 0 0 0 1">
            <PointData Scalars="SI">
              <DataArray type="Float32" Name="SI" format="ascii">0.1 0.2 0.3 0.4</DataArray>
              <DataArray type="Float32" Name="PH2" format="ascii">0 0.25 0.75 1</DataArray>
            </PointData>
            <Coordinates>
              <DataArray type="Float32" format="ascii">0 1</DataArray>
              <DataArray type="Float32" format="ascii">0</DataArray>
              <DataArray type="Float32" format="ascii">0 2</DataArray>
            </Coordinates>
          </Piece>
        </RectilinearGrid>
      </VTKFile>
    `;

    const model = buildRectilinearPointCloud(createResponse(content), 100);

    expect(model.pointCount).toBe(4);
    expect(model.bounds).toEqual([0, 1, 0, 0, 0, 2]);
    expect(Array.from(model.gridIndices)).toEqual([
      0, 0, 0,
      1, 0, 0,
      0, 0, 1,
      1, 0, 1,
    ]);
    expect(model.coordinateAxes).toEqual([
      [{ gridIndex: 0, coordinate: 0 }, { gridIndex: 1, coordinate: 1 }],
      [{ gridIndex: 0, coordinate: 0 }],
      [{ gridIndex: 0, coordinate: 0 }, { gridIndex: 1, coordinate: 2 }],
    ]);
    expect(model.scalarName).toBe('SI');
    expect(model.scalarRange).toEqual([0.1, 0.4]);
    expect(model.scalarArrays.map(array => array.name)).toEqual(['SI', 'PH2']);
    expect(model.scalarArrays[1].range).toEqual([0, 1]);
    expect(model.surfaceCellCount).toBe(1);
    expect(Array.from(model.surfaceCells)).toEqual([4, 0, 1, 3, 2]);
    expect(model.physicalTime).toEqual({
      value: 2500,
      unit: 'ns',
      source: 'field-data',
      rawName: 'physical_time_ns',
    });
  });

  it('uses piece extents when building surface cells across multiple piece files', () => {
    const response = createResponse(
      '<VTKFile type="PRectilinearGrid" TimeValue="0.002" TimeUnit="s"></VTKFile>',
      'SI',
    );
    response.piece_files = [
      {
        file_role: 'piece',
        filename: 'piece-0.vtr',
        content_encoding: 'utf-8',
        media_type: 'application/xml',
        content: `
          <VTKFile type="RectilinearGrid">
            <RectilinearGrid WholeExtent="0 1 0 0 0 1">
              <Piece Extent="0 1 0 0 0 1">
                <PointData Scalars="SI">
                  <DataArray type="Float32" Name="SI" format="ascii">0.1 0.2 0.3 0.4</DataArray>
                </PointData>
                <Coordinates>
                  <DataArray type="Float32" format="ascii">0 1</DataArray>
                  <DataArray type="Float32" format="ascii">0</DataArray>
                  <DataArray type="Float32" format="ascii">0 1</DataArray>
                </Coordinates>
              </Piece>
            </RectilinearGrid>
          </VTKFile>
        `,
        size_bytes: 1,
      },
      {
        file_role: 'piece',
        filename: 'piece-1.vtr',
        content_encoding: 'utf-8',
        media_type: 'application/xml',
        content: `
          <VTKFile type="RectilinearGrid">
            <RectilinearGrid WholeExtent="2 3 0 0 0 1">
              <Piece Extent="2 3 0 0 0 1">
                <PointData Scalars="SI">
                  <DataArray type="Float32" Name="SI" format="ascii">0.5 0.6 0.7 0.8</DataArray>
                </PointData>
                <Coordinates>
                  <DataArray type="Float32" format="ascii">2 3</DataArray>
                  <DataArray type="Float32" format="ascii">0</DataArray>
                  <DataArray type="Float32" format="ascii">0 1</DataArray>
                </Coordinates>
              </Piece>
            </RectilinearGrid>
          </VTKFile>
        `,
        size_bytes: 1,
      },
    ];
    response.total_piece_files = 2;

    const model = buildRectilinearPointCloud(response, 100);

    expect(model.surfaceCellCount).toBe(3);
    expect(model.physicalTime).toEqual({
      value: 0.002,
      unit: 's',
      source: 'attribute',
      rawName: 'TimeValue',
    });
    expect(Array.from(model.gridIndices)).toEqual([
      0, 0, 0,
      1, 0, 0,
      0, 0, 1,
      1, 0, 1,
      2, 0, 0,
      3, 0, 0,
      2, 0, 1,
      3, 0, 1,
    ]);
    expect(model.coordinateAxes[0]).toEqual([
      { gridIndex: 0, coordinate: 0 },
      { gridIndex: 1, coordinate: 1 },
      { gridIndex: 2, coordinate: 2 },
      { gridIndex: 3, coordinate: 3 },
    ]);
  });

  it('preserves source point coordinates as cell boundaries for cell data probing', () => {
    const content = `
      <VTKFile type="RectilinearGrid">
        <RectilinearGrid WholeExtent="0 2 0 0 0 0">
          <Piece Extent="0 2 0 0 0 0">
            <CellData Scalars="SI">
              <DataArray type="Float32" Name="SI" format="ascii">10 20</DataArray>
            </CellData>
            <Coordinates>
              <DataArray type="Float32" format="ascii">0 1 2</DataArray>
              <DataArray type="Float32" format="ascii">0</DataArray>
              <DataArray type="Float32" format="ascii">0</DataArray>
            </Coordinates>
          </Piece>
        </RectilinearGrid>
      </VTKFile>
    `;

    const model = buildRectilinearPointCloud(createResponse(content), 100);

    expect(model.dataMode).toBe('cell');
    expect(Array.from(model.points)).toEqual([0.5, 0, 0, 1.5, 0, 0]);
    expect(model.coordinateAxes[0]).toEqual([
      { gridIndex: 0, coordinate: 0 },
      { gridIndex: 1, coordinate: 1 },
      { gridIndex: 2, coordinate: 2 },
    ]);
  });

  it('uses backend physical_time before VTK XML time metadata', () => {
    const response = createResponse(`
      <VTKFile type="RectilinearGrid">
        <FieldData>
          <DataArray type="Float64" Name="physical_time_ns" format="ascii">2500</DataArray>
        </FieldData>
        <RectilinearGrid WholeExtent="0 1 0 0 0 0">
          <Piece Extent="0 1 0 0 0 0">
            <PointData Scalars="SI">
              <DataArray type="Float32" Name="SI" format="ascii">0.1 0.2</DataArray>
            </PointData>
            <Coordinates>
              <DataArray type="Float32" format="ascii">0 1</DataArray>
              <DataArray type="Float32" format="ascii">0</DataArray>
              <DataArray type="Float32" format="ascii">0</DataArray>
            </Coordinates>
          </Piece>
        </RectilinearGrid>
      </VTKFile>
    `);
    response.physical_time = 0.444458924107473;

    const model = buildRectilinearPointCloud(response, 100);

    expect(model.physicalTime).toEqual({
      value: 0.444458924107473,
      unit: 's',
      source: 'backend',
      rawName: 'physical_time',
    });
  });

  it('decodes base64 encoded VTK XML content', () => {
    const content = `
      <VTKFile type="RectilinearGrid">
        <RectilinearGrid WholeExtent="0 1 0 0 0 0">
          <Piece Extent="0 1 0 0 0 0">
            <PointData Scalars="SI">
              <DataArray type="Float32" Name="SI" format="ascii">0.1 0.2</DataArray>
            </PointData>
            <Coordinates>
              <DataArray type="Float32" format="ascii">0 1</DataArray>
              <DataArray type="Float32" format="ascii">0</DataArray>
              <DataArray type="Float32" format="ascii">0</DataArray>
            </Coordinates>
          </Piece>
        </RectilinearGrid>
      </VTKFile>
    `;
    const response = createResponse(Buffer.from(content, 'utf8').toString('base64'));
    response.content_encoding = 'base64';

    const model = buildRectilinearPointCloud(response, 100);

    expect(model.pointCount).toBe(2);
    expect(model.scalarName).toBe('SI');
    expect(Array.from(model.scalars ?? [])).toEqual([
      expect.closeTo(0.1),
      expect.closeTo(0.2),
    ]);
  });

  it('parses numeric UTF-8 DataArray text even when a stale binary marker remains', () => {
    const content = `
      <VTKFile type="RectilinearGrid">
        <RectilinearGrid WholeExtent="0 1 0 0 0 0">
          <Piece Extent="0 1 0 0 0 0">
            <PointData Scalars="ElectricPotential_V">
              <DataArray type="Float32" Name="ElectricPotential_V" format="binary">-0.25 0.75</DataArray>
            </PointData>
            <Coordinates>
              <DataArray type="Float32" format="binary">0 1</DataArray>
              <DataArray type="Float32" format="binary">0</DataArray>
              <DataArray type="Float32" format="binary">0</DataArray>
            </Coordinates>
          </Piece>
        </RectilinearGrid>
      </VTKFile>
    `;

    const model = buildRectilinearPointCloud(
      createResponse(content, 'ElectricPotential_V'),
      100,
    );

    expect(model.pointCount).toBe(2);
    expect(model.scalarName).toBe('ElectricPotential_V');
    expect(Array.from(model.scalars ?? [])).toEqual([
      expect.closeTo(-0.25),
      expect.closeTo(0.75),
    ]);
  });

  it.each([
    { compressed: false, compressor: '' },
    { compressed: true, compressor: ' compressor="vtkZLibDataCompressor"' },
  ])('decodes a standard VTK inline binary DataArray (compressed=$compressed)', ({
    compressed,
    compressor,
  }) => {
    const scalarPayload = encodeInlineBinary([-0.25, 0.75], compressed);
    const xPayload = encodeInlineBinary([0, 1], compressed);
    const singletonPayload = encodeInlineBinary([0], compressed);
    const content = `
      <VTKFile type="RectilinearGrid" byte_order="LittleEndian" header_type="UInt32"${compressor}>
        <RectilinearGrid WholeExtent="0 1 0 0 0 0">
          <Piece Extent="0 1 0 0 0 0">
            <PointData Scalars="ElectricPotential_V">
              <DataArray type="Float32" Name="ElectricPotential_V" format="binary">${scalarPayload}</DataArray>
            </PointData>
            <Coordinates>
              <DataArray type="Float32" format="binary">${xPayload}</DataArray>
              <DataArray type="Float32" format="binary">${singletonPayload}</DataArray>
              <DataArray type="Float32" format="binary">${singletonPayload}</DataArray>
            </Coordinates>
          </Piece>
        </RectilinearGrid>
      </VTKFile>
    `;

    const model = buildRectilinearPointCloud(
      createResponse(content, 'ElectricPotential_V'),
      100,
    );

    expect(model.pointCount).toBe(2);
    expect(model.scalarName).toBe('ElectricPotential_V');
    expect(Array.from(model.scalars ?? [])).toEqual([
      expect.closeTo(-0.25),
      expect.closeTo(0.75),
    ]);
  });
});
