export type MpiSlotValidationError = 'invalid' | 'exceeds-available-slots' | null;

function isValidMpiSlot(value: string): boolean {
  const normalizedValue = value.trim();
  if (!/^\d+$/.test(normalizedValue)) return false;

  const slot = Number(normalizedValue);
  return Number.isSafeInteger(slot) && slot >= 1;
}

/**
 * Capacity is enforced only when the node-monitoring response has a usable
 * value. Missing monitoring data must not be interpreted as zero capacity.
 */
export function getMpiSlotValidationError(
  value: string,
  availableCpuSlots: number | null | undefined,
): MpiSlotValidationError {
  if (!isValidMpiSlot(value)) return 'invalid';
  if (
    typeof availableCpuSlots !== 'number'
    || !Number.isSafeInteger(availableCpuSlots)
    || availableCpuSlots < 0
  ) return null;

  return Number(value.trim()) > availableCpuSlots
    ? 'exceeds-available-slots'
    : null;
}
