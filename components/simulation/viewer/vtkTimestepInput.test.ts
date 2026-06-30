import { describe, expect, it } from 'vitest';

import {
  getDirectTimestepMax,
  parseDirectTimestepInput,
} from './vtkTimestepInput';

describe('parseDirectTimestepInput', () => {
  it('accepts an integer between zero and the inclusive max timestep', () => {
    expect(parseDirectTimestepInput('7', 20)).toEqual({
      timestep: 7,
      error: null,
    });
  });

  it('rejects empty, negative, decimal, and out-of-range values', () => {
    expect(parseDirectTimestepInput('', 20).error).toBe('이동할 timestep 정수를 입력하세요.');
    expect(parseDirectTimestepInput('-1', 20).error).toBe('0부터 20 사이의 정수 timestep을 입력하세요.');
    expect(parseDirectTimestepInput('1.5', 20).error).toBe('0부터 20 사이의 정수 timestep을 입력하세요.');
    expect(parseDirectTimestepInput('21', 20).error).toBe('0부터 20 사이의 정수 timestep을 입력하세요.');
  });

  it('normalizes the inclusive max from the last timestep metadata', () => {
    expect(getDirectTimestepMax(10.8)).toBe(10);
    expect(getDirectTimestepMax(null)).toBeNull();
  });
});
