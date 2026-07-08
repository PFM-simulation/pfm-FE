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
    expect(parseDirectTimestepInput('', 20).error).toBe('Enter a timestep to move to.');
    expect(parseDirectTimestepInput('-1', 20).error).toBe('Enter an integer timestep between 0 and 20 inclusive.');
    expect(parseDirectTimestepInput('1.5', 20).error).toBe('Enter an integer timestep between 0 and 20 inclusive.');
    expect(parseDirectTimestepInput('21', 20).error).toBe('Enter an integer timestep between 0 and 20 inclusive.');
  });

  it('normalizes the inclusive max from the last timestep metadata', () => {
    expect(getDirectTimestepMax(10.8)).toBe(10);
    expect(getDirectTimestepMax(null)).toBeNull();
  });
});
