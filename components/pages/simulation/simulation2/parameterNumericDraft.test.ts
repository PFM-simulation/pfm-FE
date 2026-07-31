import { describe, expect, it } from 'vitest';

import { parseCompleteNumericDraft } from './parameterNumericDraft';

describe('parameter numeric draft parsing', () => {
  it('parses complete decimal and scientific notation values', () => {
    expect(parseCompleteNumericDraft('0.07')).toBe(0.07);
    expect(parseCompleteNumericDraft('1e-3')).toBe(0.001);
    expect(parseCompleteNumericDraft('-2.5')).toBe(-2.5);
  });

  it('rejects incomplete or non-finite numeric text', () => {
    expect(parseCompleteNumericDraft('')).toBeNull();
    expect(parseCompleteNumericDraft('1e')).toBeNull();
    expect(parseCompleteNumericDraft('Infinity')).toBeNull();
  });
});
