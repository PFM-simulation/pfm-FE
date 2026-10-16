import type { NodeCpuUsageItem } from '@/lib/api/nodeMonitoring';

export type MpiSlotValidationError = 'invalid' | 'capacity-unavailable' | 'exceeds-available-slots' | null;

const MINIMUM_RESERVED_SLOTS_PER_NODE = 2;

/** Preserve two slots even if the monitoring server reports a smaller reserve. */
export function getManualMpiAvailableSlots(node: NodeCpuUsageItem | null | undefined): number | null {
  if (!node) return null;
  const { totalCpus, reservedCpus, availableCpuSlots } = node;
  if (
    !Number.isSafeInteger(totalCpus) || totalCpus < 0
    || !Number.isSafeInteger(reservedCpus) || reservedCpus < 0 || reservedCpus > totalCpus
    || !Number.isSafeInteger(availableCpuSlots)
    || availableCpuSlots < 0 || availableCpuSlots > totalCpus - reservedCpus
  ) return null;

  return Math.max(0, availableCpuSlots - Math.max(0, MINIMUM_RESERVED_SLOTS_PER_NODE - reservedCpus));
}

function isValidMpiSlot(value: string): boolean {
  const normalizedValue = value.trim();
  if (!/^\d+$/.test(normalizedValue)) return false;

  const slot = Number(normalizedValue);
  return Number.isSafeInteger(slot) && slot >= 1;
}

/**
 * Manual allocation cannot proceed without a usable monitoring capacity.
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
  ) return 'capacity-unavailable';

  return Number(value.trim()) > availableCpuSlots
    ? 'exceeds-available-slots'
    : null;
}
