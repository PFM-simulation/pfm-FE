import { describe, expect, it } from 'vitest';

import {
  getCacheIntervalForTimestepStep,
  getDirectTimestepMax,
  parseDirectTimestepInput,
  parseTimestepJumpSizeInput,
} from './vtkTimestepInput';

describe('getCacheIntervalForTimestepStep', () => {
  it('aligns one-step navigation to one and an N-step jump to N', () => {
    expect(getCacheIntervalForTimestepStep(-1)).toBe(1);
    expect(getCacheIntervalForTimestepStep(1)).toBe(1);
    expect(getCacheIntervalForTimestepStep(5)).toBe(5);
  });
});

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

describe('parseTimestepJumpSizeInput', () => {
  it('accepts a positive integer step', () => {
    expect(parseTimestepJumpSizeInput('5')).toEqual({
      step: 5,
      error: null,
    });
  });

  it('rejects empty, zero, negative, and decimal steps', () => {
    expect(parseTimestepJumpSizeInput('').error).toBe('Enter a timestep jump size.');
    expect(parseTimestepJumpSizeInput('0').error).toBe('Enter a positive integer timestep jump size.');
    expect(parseTimestepJumpSizeInput('-2').error).toBe('Enter a positive integer timestep jump size.');
    expect(parseTimestepJumpSizeInput('1.5').error).toBe('Enter a positive integer timestep jump size.');
  });
});
