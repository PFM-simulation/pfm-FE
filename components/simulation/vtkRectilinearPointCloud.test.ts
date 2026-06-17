import { describe, expect, it } from 'vitest';

import type { ResultFieldTimestepContentResponse } from '@/lib/api/results';
import { buildRectilinearPointCloud } from './vtkRectilinearPointCloud';

function createResponse(content: string, field = 'SI'): ResultFieldTimestepContentResponse {
  return {
    user_uuid: 'user-1',
    simulation_id: 'simulation-1',
    field,
    timestep: 7,
    filename: `${field}.vtr`,
    content,
    content_encoding: 'utf-8',
    media_type: 'application/xml',
    size_bytes: content.length,
    piece_files: [],
    total_piece_files: 0,
  };
}

describe('buildRectilinearPointCloud', () => {
  it('keeps grid indices, bounds, and all point scalar arrays for analysis', () => {
    const content = `
      <VTKFile type="RectilinearGrid">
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
    expect(model.scalarName).toBe('SI');
    expect(model.scalarRange).toEqual([0.1, 0.4]);
    expect(model.scalarArrays.map(array => array.name)).toEqual(['SI', 'PH2']);
    expect(model.scalarArrays[1].range).toEqual([0, 1]);
  });
});
