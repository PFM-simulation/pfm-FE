import { describe, expect, it } from 'vitest';

import { getMpiSlotValidationError } from '@/components/pages/simulation/simulation2/mpiSlotCapacity';

describe('manual MPI slot capacity validation', () => {
  it('rejects a slot allocation above the selected node capacity', () => {
    expect(getMpiSlotValidationError('150', 126)).toBe('exceeds-available-slots');
  });

  it('allows the full remaining capacity but not a node with zero capacity', () => {
    expect(getMpiSlotValidationError('126', 126)).toBeNull();
    expect(getMpiSlotValidationError('1', 0)).toBe('exceeds-available-slots');
  });

  it('keeps basic integer validation separate from capacity validation', () => {
    expect(getMpiSlotValidationError('0', 126)).toBe('invalid');
    expect(getMpiSlotValidationError('1.5', 126)).toBe('invalid');
    expect(getMpiSlotValidationError('', 126)).toBe('invalid');
  });

  it('does not treat missing or malformed monitoring data as zero capacity', () => {
    expect(getMpiSlotValidationError('150', undefined)).toBeNull();
    expect(getMpiSlotValidationError('150', null)).toBeNull();
    expect(getMpiSlotValidationError('150', Number.NaN)).toBeNull();
  });
});
