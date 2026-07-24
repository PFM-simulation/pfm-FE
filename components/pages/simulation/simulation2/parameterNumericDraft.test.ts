import { describe, expect, it } from 'vitest';

import {
  getCoreNumericDraftKey,
  isInvalidCoreNumericDraft,
} from './parameterNumericDraft';

describe('parameter numeric draft validation', () => {
  it('allows blank optional overrides but requires explicit positive finite values', () => {
    const coolingRate = getCoreNumericDraftKey('coolingRate');
    const gridSize = getCoreNumericDraftKey('gridSize.0');

    expect(isInvalidCoreNumericDraft(coolingRate, '')).toBe(false);
    expect(isInvalidCoreNumericDraft(gridSize, '  ')).toBe(false);
    expect(isInvalidCoreNumericDraft(coolingRate, '0')).toBe(true);
    expect(isInvalidCoreNumericDraft(coolingRate, '-1')).toBe(true);
    expect(isInvalidCoreNumericDraft(coolingRate, '1e-3')).toBe(false);
    expect(isInvalidCoreNumericDraft(gridSize, '1.5')).toBe(true);
    expect(isInvalidCoreNumericDraft(gridSize, '64')).toBe(false);
  });

  it('treats solute composition values as weight fractions without converting percentages', () => {
    const solute = getCoreNumericDraftKey('composition.solutes.Si');

    expect(isInvalidCoreNumericDraft(solute, '0.07')).toBe(false);
    expect(isInvalidCoreNumericDraft(solute, '7')).toBe(true);
    expect(isInvalidCoreNumericDraft(solute, '-0.1')).toBe(true);
    expect(isInvalidCoreNumericDraft(solute, '1')).toBe(true);
    expect(isInvalidCoreNumericDraft(solute, '')).toBe(true);
  });
});
