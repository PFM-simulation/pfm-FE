import { describe, expect, it } from 'vitest';

import { VtkRequestCache } from '@/components/simulation/viewer/VtkRequestCache';
import { buildRectilinearPointCloud } from '@/components/simulation/viewer/vtkRectilinearPointCloud';

import {
  CMSL_CLUSTER_MOCK_VTK_FILES,
  cmslClusterVtkMockDataSource,
  getCmslClusterMockVtkFile,
} from './cmslClusterVtkMockDataSource';

describe('cmslClusterVtkMockDataSource', () => {
  it('exposes stable file descriptors with independent one-timestep result keys', () => {
    expect(CMSL_CLUSTER_MOCK_VTK_FILES).toHaveLength(5);
    expect(new Set(CMSL_CLUSTER_MOCK_VTK_FILES.map(file => file.resultId)).size).toBe(5);

    CMSL_CLUSTER_MOCK_VTK_FILES.forEach(file => {
      expect(getCmslClusterMockVtkFile(file.fileName)).toEqual(file);
    });
    expect(getCmslClusterMockVtkFile('unknown.vtr')).toBeNull();
  });

  it('loads a selected PVTR mock through the shared cache and parses its VTR piece', async () => {
    const selectedFile = getCmslClusterMockVtkFile('phase_000240.pvtr');
    expect(selectedFile).not.toBeNull();
    if (!selectedFile) return;

    const cache = new VtkRequestCache(4, cmslClusterVtkMockDataSource);
    await expect(cache.getTimesteps(selectedFile.resultId, selectedFile.fieldName)).resolves.toEqual({
      total_timesteps: 1,
      timesteps: [240],
    });

    const rootOnly = await cache.getContent(
      selectedFile.resultId,
      selectedFile.fieldName,
      selectedFile.timestep,
    );
    expect(rootOnly.piece_files).toEqual([]);
    expect(rootOnly.content).toContain('PRectilinearGrid');

    const withPieces = await cache.getContent(
      selectedFile.resultId,
      selectedFile.fieldName,
      selectedFile.timestep,
      { includePieces: true },
    );
    const model = buildRectilinearPointCloud(withPieces);

    expect(withPieces.piece_files).toHaveLength(1);
    expect(model.pointCount).toBe(25);
    expect(model.surfaceCellCount).toBe(16);
    expect(model.scalarName).toBe('phase');
    expect(model.scalarRange?.[0]).toBeGreaterThanOrEqual(0);
    expect(model.scalarRange?.[1]).toBeLessThanOrEqual(1);

    cache.clear();
  });

  it('loads a direct VTR mock without requesting any piece files', async () => {
    const selectedFile = getCmslClusterMockVtkFile('temperature_000240.vtr');
    expect(selectedFile).not.toBeNull();
    if (!selectedFile) return;

    const response = await cmslClusterVtkMockDataSource.getContent(
      selectedFile.resultId,
      selectedFile.fieldName,
      selectedFile.timestep,
      { includePieces: true },
    );
    const model = buildRectilinearPointCloud(response);

    expect(response.piece_files).toEqual([]);
    expect(response.content).toContain('RectilinearGrid');
    expect(model.scalarName).toBe('temperature');
    expect(model.scalarRange?.[0]).toBeGreaterThanOrEqual(900);
    expect(model.scalarRange?.[1]).toBeLessThanOrEqual(1600);
  });

  it('rejects unknown result, field, timestep, and an already-aborted read', async () => {
    const selectedFile = CMSL_CLUSTER_MOCK_VTK_FILES[0];

    await expect(
      cmslClusterVtkMockDataSource.listTimesteps('unknown-result', selectedFile.fieldName),
    ).rejects.toThrow('Unknown CMSL Cluster mock VTK source.');
    await expect(
      cmslClusterVtkMockDataSource.getContent(
        selectedFile.resultId,
        'unknown-field',
        selectedFile.timestep,
      ),
    ).rejects.toThrow('Unknown CMSL Cluster mock VTK source.');
    await expect(
      cmslClusterVtkMockDataSource.getContent(
        selectedFile.resultId,
        selectedFile.fieldName,
        selectedFile.timestep + 1,
      ),
    ).rejects.toThrow('Unknown CMSL Cluster mock VTK timestep.');

    const controller = new AbortController();
    controller.abort();
    await expect(
      cmslClusterVtkMockDataSource.getContent(
        selectedFile.resultId,
        selectedFile.fieldName,
        selectedFile.timestep,
        { signal: controller.signal },
      ),
    ).rejects.toMatchObject({ name: 'AbortError' });
  });
});
