import { describe, expect, it } from 'vitest';

import {
  buildCustomFieldPointCloud,
  encodeCustomFieldSelection,
  getCustomFieldExpression,
  parseCustomFieldExpression,
  parseCustomFieldSelection,
} from './vtkCustomField';
import type { VtkRectilinearPointCloud } from './vtkRectilinearPointCloud';

function createModel(): VtkRectilinearPointCloud {
  const siValues = Float32Array.from([0.1, 0.2, 0.3, 0.4]);
  const mnValues = Float32Array.from([1, 2, 3, 4]);

  return {
    points: Float32Array.from([
      0, 0, 0,
      1, 0, 0,
      0, 0, 1,
      1, 0, 1,
    ]),
    scalars: siValues,
    scalarName: 'Si',
    scalarRange: [0.1, 0.4],
    scalarArrays: [
      { name: 'Si', values: siValues, range: [0.1, 0.4] },
      { name: 'Mn', values: mnValues, range: [1, 4] },
    ],
    gridIndices: Int32Array.from([
      0, 0, 0,
      1, 0, 0,
      0, 0, 1,
      1, 0, 1,
    ]),
    coordinateAxes: [
      [{ gridIndex: 0, coordinate: 0 }, { gridIndex: 1, coordinate: 1 }],
      [{ gridIndex: 0, coordinate: 0 }],
      [{ gridIndex: 0, coordinate: 0 }, { gridIndex: 1, coordinate: 1 }],
    ],
    surfaceCells: Uint32Array.from([4, 0, 1, 3, 2]),
    bounds: [0, 1, 0, 0, 0, 1],
    pointCount: 4,
    surfaceCellCount: 1,
    sourcePointCount: 4,
    sampled: false,
    dataMode: 'point',
    physicalTime: null,
  };
}

describe('vtkCustomField', () => {
  it('parses field expressions with implicit multiplication and case-insensitive field names', () => {
    const result = parseCustomFieldExpression('Mn+2si', ['Si', 'Mn']);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.spec.referencedFields).toEqual(['Mn', 'Si']);
    expect(result.spec.encodedFieldName).toBe(encodeCustomFieldSelection('Mn+2si'));
  });

  it('rejects expressions that reference unavailable fields', () => {
    const result = parseCustomFieldExpression('Mn+2Fe', ['Si', 'Mn']);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.invalidFields).toEqual(['Fe']);
  });

  it('round-trips encoded custom field selections', () => {
    const encoded = encodeCustomFieldSelection('Mn+2Si');

    expect(getCustomFieldExpression(encoded)).toBe('Mn+2Si');
    const parsed = parseCustomFieldSelection(encoded, ['Si', 'Mn']);
    expect(parsed?.ok).toBe(true);
  });

  it('builds a custom scalar array while keeping source field arrays available', () => {
    const parsed = parseCustomFieldExpression('Mn+2Si', ['Si', 'Mn']);
    if (!parsed.ok) throw new Error(parsed.error);

    const model = buildCustomFieldPointCloud(createModel(), [], parsed.spec);

    expect(model.scalarName).toBe('custom(Mn+2Si)');
    expect(model.scalarArrays.map(array => array.name)).toEqual(['Si', 'Mn', 'custom(Mn+2Si)']);
    expect(Array.from(model.scalars ?? [])).toEqual([
      expect.closeTo(1.2),
      expect.closeTo(2.4),
      expect.closeTo(3.6),
      expect.closeTo(4.8),
    ]);
    expect(model.scalarRange).toEqual([expect.closeTo(1.2), expect.closeTo(4.8)]);
  });
});
