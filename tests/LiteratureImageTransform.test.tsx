import { describe, expect, it } from 'vitest';
import {
  imageCropFromDrag,
  imageDisplayGeometry,
  isValidLiteratureImageTransform,
  ORIGINAL_IMAGE_TRANSFORM,
} from '@/components/simulation/comparison/literatureImageTransform';

describe('original-preserving literature image alignment', () => {
  it.each([
    [0, 200, 300, ''],
    [90, 300, 200, 'translate(300 0) rotate(90)'],
    [180, 200, 300, 'translate(200 300) rotate(180)'],
    [270, 300, 200, 'translate(0 200) rotate(270)'],
  ] as const)('preserves the same original crop through %s degree rotation', (rotation, width, height, rotationTransform) => {
    const transform = { rotation, crop: { x: 0.1, y: 0.2, width: 0.2, height: 0.5 }, zoom: 3 };
    const original = structuredClone(transform);
    expect(imageDisplayGeometry(1000, 600, transform)).toEqual({
      width, height, rotationTransform, cropTransform: 'translate(-100 -120)',
    });
    expect(transform).toEqual(original);
  });

  it('maps reverse-direction drags into normalized original-image coordinates', () => {
    expect(imageCropFromDrag({ x: 1.2, y: 0.8 }, { x: 0.2, y: -0.2 }))
      .toEqual({ x: 0.2, y: 0, width: 0.8, height: 0.8 });
    expect(imageCropFromDrag({ x: 0.2, y: 0.2 }, { x: 0.201, y: 0.8 })).toBeNull();
    expect(imageCropFromDrag({ x: NaN, y: 0 }, { x: 1, y: 1 })).toBeNull();
  });

  it.each([
    { rotation: 45 }, { zoom: Infinity }, { zoom: 0.5 }, { zoom: 4.1 },
    { crop: { x: 0.8, y: 0, width: 0.3, height: 1 } },
    { crop: { x: 0, y: 0, width: 0, height: 1 } },
    { crop: { x: 0, y: -0.1, width: 1, height: 1 } },
  ])('rejects invalid display metadata without changing the source %j', change => {
    const transform = { ...ORIGINAL_IMAGE_TRANSFORM, ...change } as typeof ORIGINAL_IMAGE_TRANSFORM;
    expect(isValidLiteratureImageTransform(transform)).toBe(false);
    expect(() => imageDisplayGeometry(100, 200, transform)).toThrow();
  });
});
