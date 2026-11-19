import { describe, expect, it } from 'vitest';
import { selectArchiveLabels } from '@/lib/resultArchiveSelection';

describe('representative archive selection', () => {
  it('uses existing sparse output labels and preserves endpoints/current frame', () => {
    const labels = [930, 2, 80, 9, 19, 44, 550, 600, 810, 900];
    const selected = selectArchiveLabels(labels, 19, 5);
    expect(selected).toHaveLength(5);
    expect(selected[0]).toBe(2); expect(selected.at(-1)).toBe(930); expect(selected).toContain(19);
    expect(selected.every(value => labels.includes(value))).toBe(true);
    expect(labels[0]).toBe(930);
  });
  it('covers the sorted catalog without claiming uniform physical times', () => {
    expect(selectArchiveLabels([0, 1, 2, 9999, 10000], 2, 3)).toEqual([0, 2, 10000]);
  });
  it('retains all available frames when fewer than the budget exist', () => {
    expect(selectArchiveLabels([7], 7, 8)).toEqual([7]);
    expect(selectArchiveLabels([9, 2], null, 8)).toEqual([2, 9]);
  });
  it.each([[], [1, 1], [0, NaN], [0, .5], [-1, 1], [0, Infinity]].map(labels => ({ labels })))('rejects an incomplete or invalid catalog $labels', ({ labels }) => {
    expect(() => selectArchiveLabels(labels, null)).toThrow();
  });
  it('rejects a stale displayed label instead of silently choosing another frame', () => {
    expect(() => selectArchiveLabels([0, 10, 50], 1)).toThrow();
    expect(() => selectArchiveLabels([0, 10], null, 2)).toThrow();
  });
});
