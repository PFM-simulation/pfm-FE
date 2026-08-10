import { describe, expect, it } from 'vitest';

import {
  expandLegacyWeightFractionValues,
  formatLabDoubleLiteral,
  normalizeWeightFractionLiteral,
  parseCompleteNumericDraft,
  parseWeightFractionDraft,
  validateWeightFractionLiterals,
} from './parameterNumericDraft';

describe('parameter numeric draft parsing', () => {
  it('parses complete decimal and scientific notation values', () => {
    expect(parseCompleteNumericDraft('0.07')).toBe(0.07);
    expect(parseCompleteNumericDraft('1e-3')).toBe(0.001);
    expect(parseCompleteNumericDraft('5.0D-03')).toBe(0.005);
    expect(parseCompleteNumericDraft('-2.5')).toBe(-2.5);
  });

  it('rejects incomplete or non-finite numeric text', () => {
    expect(parseCompleteNumericDraft('')).toBeNull();
    expect(parseCompleteNumericDraft('1e')).toBeNull();
    expect(parseCompleteNumericDraft('Infinity')).toBeNull();
  });

  it('accepts human-friendly weight fraction formats', () => {
    expect(parseWeightFractionDraft('0.005')).toBe(0.005);
    expect(parseWeightFractionDraft('5e-3')).toBe(0.005);
    expect(parseWeightFractionDraft('5.0D-03')).toBe(0.005);
    expect(parseWeightFractionDraft('0.5%')).toBe(0.005);
    expect(parseWeightFractionDraft('5')).toBeNull();
  });

  it('formats outbound values as canonical Lab D-notation', () => {
    expect(formatLabDoubleLiteral(0)).toBe('0.0D+00');
    expect(normalizeWeightFractionLiteral('0.005')).toBe('5.0D-03');
    expect(normalizeWeightFractionLiteral('5e-3')).toBe('5.0D-03');
    expect(normalizeWeightFractionLiteral('0.5%')).toBe('5.0D-03');
    expect(normalizeWeightFractionLiteral('0.125')).toBe('1.25D-01');
  });

  it('rejects invalid fractions and complete solute totals at or above one', () => {
    expect(validateWeightFractionLiterals(['0.4', '0.5'])).toBeNull();
    expect(validateWeightFractionLiterals(['0.4', null])).toBeNull();
    expect(validateWeightFractionLiterals(['0.4', '0.6'])).toBe('sum');
    expect(validateWeightFractionLiterals(['7', '0.1'])).toBe('invalid');
  });

  it('expands legacy comma or semicolon composition values before validation', () => {
    expect(expandLegacyWeightFractionValues([' 0.07, 0.01 ', '5e-3;0.5%', null])).toEqual([
      '0.07',
      '0.01',
      '5e-3',
      '0.5%',
      null,
    ]);
    expect(validateWeightFractionLiterals(
      expandLegacyWeightFractionValues(['0.07,0.01']),
    )).toBeNull();
  });
});
