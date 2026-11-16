import { expect, it } from 'vitest';
import { comparisonFrameCapture } from '@/components/simulation/comparison/comparisonFrameCapture';
import type { VtkRectilinearPointCloud } from '@/components/simulation/viewer/vtkRectilinearPointCloud';
import type { ResultFieldTimestepContentResponse } from '@/lib/api/results';

const content: ResultFieldTimestepContentResponse = { field: 'iPH1', timestep: 2, physical_time: 0.02,
  content_version: 'a'.repeat(64), filename: 'iPH1.vtr', content: '', content_encoding: 'utf-8', media_type: 'text/xml', size_bytes: 100, piece_files: [], total_piece_files: 0 };
const overlayContent = { ...content, field: 'rP2', content_version: 'b'.repeat(64) };
const model: VtkRectilinearPointCloud = { points: new Float32Array([0, 0, 0]), scalars: new Float32Array([1]), scalarName: 'iPH1', scalarRange: [1, 1],
  scalarArrays: [], gridIndices: new Int32Array([0, 0, 0]), coordinateAxes: [[], [], []], surfaceCells: new Uint32Array(), bounds: [0, 0, 0, 0, 0, 0],
  pointCount: 1, surfaceCellCount: 0, sourcePointCount: 1, sampled: false, dataMode: 'point', physicalTime: null };

it('binds the exact completed original array instead of the pending timestep', () => {
  expect(comparisonFrameCapture('result', 'iPH1', content, model, 2, null)?.frame).toEqual({
    resultId: 'result', fieldName: 'iPH1', arrayAssociation: 'point', component: 0, outputTimestep: 2, expectedContentVersion: 'a'.repeat(64), expectedPhysicalTime: 0.02,
  });
  expect(comparisonFrameCapture('result', 'iPH1', content, model, 3, null)).toBeNull();
  expect(comparisonFrameCapture('result', 'another-field', content, model, 2, null)).toBeNull();
});

it('keeps both original field hashes and the display threshold without declaring compound fractions', () => {
  const overlayModel = { ...model, interfaceOverlay: { baseField: 'iPH1', interfaceField: 'rP2', threshold: 0.1, ids: [1], maskedPointCount: 0 } };
  const capture = comparisonFrameCapture('result', 'iPH1', content, overlayModel, 2, overlayContent);
  expect(capture?.frame.component).toBe('scalar');
  expect(capture?.overlay).toEqual({ fieldName: 'rP2', threshold: 0.1, contentVersion: 'b'.repeat(64) });
  for (const changed of [{ physical_time: 0.03 }, { timestep: 3 }, { content_version: '' }, { field: 'iPH1' }]) {
    expect(comparisonFrameCapture('result', 'iPH1', content, overlayModel, 2, { ...overlayContent, ...changed })).toBeNull();
  }
});
