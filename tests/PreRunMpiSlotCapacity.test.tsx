import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';

import { PreRunReviewDialog } from '@/components/pages/simulation/simulation2/PreRunReviewDialog';
import {
  getManualMpiAvailableSlots,
  getMpiSlotValidationError,
} from '@/components/pages/simulation/simulation2/mpiSlotCapacity';
import { isManualMpiAllocationAvailable } from '@/components/pages/simulation/simulation2/manualMpiAllocationService';
import { getNodeCpuUsage, type NodeCpuUsageItem } from '@/lib/api/nodeMonitoring';

vi.mock('@/lib/api/nodeMonitoring', () => ({ getNodeCpuUsage: vi.fn() }));

afterEach(cleanup);

const node: NodeCpuUsageItem = {
  node: 'i001',
  totalCpus: 50,
  reservedCpus: 2,
  usableCpus: 48,
  availableCpuSlots: 8,
  loadAverage1m: 12.5,
  loadAverage5m: 10,
  loadAverage15m: 8,
  cpuUsagePercent: 80,
};

describe('manual MPI two-slot reserve', () => {
  beforeEach(() => vi.clearAllMocks());

  it('keeps the upstream two-slot reserve and adds any missing reserve', () => {
    expect(getManualMpiAvailableSlots(node)).toBe(8);
    expect(getManualMpiAvailableSlots({ ...node, reservedCpus: 1, availableCpuSlots: 9 })).toBe(8);
    expect(getManualMpiAvailableSlots({ ...node, reservedCpus: 0, availableCpuSlots: 10 })).toBe(8);
    expect(getManualMpiAvailableSlots({ ...node, reservedCpus: 0, availableCpuSlots: 1 })).toBe(0);
  });

  it('blocks a missing or malformed capacity instead of allowing a blind allocation', () => {
    expect(getManualMpiAvailableSlots(undefined)).toBeNull();
    expect(getManualMpiAvailableSlots({ ...node, reservedCpus: 51 })).toBeNull();
    expect(getMpiSlotValidationError('8', null)).toBe('capacity-unavailable');
    expect(getMpiSlotValidationError('9', 8)).toBe('exceeds-available-slots');
    expect(getMpiSlotValidationError('8', 8)).toBeNull();
    expect(getMpiSlotValidationError('0', 8)).toBe('invalid');
  });

  it('checks a fresh snapshot before each manual submission', async () => {
    vi.mocked(getNodeCpuUsage)
      .mockResolvedValueOnce({ totalNodes: 1, checkedAt: 'now', reservedCpusPerNode: 2, nodes: [node] })
      .mockResolvedValueOnce({ totalNodes: 1, checkedAt: 'later', reservedCpusPerNode: 2, nodes: [{ ...node, availableCpuSlots: 7 }] });

    expect(await isManualMpiAllocationAvailable(['i001:8'])).toBe(true);
    expect(await isManualMpiAllocationAvailable(['i001:8'])).toBe(false);
    expect(getNodeCpuUsage).toHaveBeenCalledTimes(2);
  });

  it('blocks submission if monitoring fails or the selected node is absent', async () => {
    vi.mocked(getNodeCpuUsage)
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ totalNodes: 1, checkedAt: 'now', reservedCpusPerNode: 2, nodes: [node] });

    expect(await isManualMpiAllocationAvailable(['i001:1'])).toBe(false);
    expect(await isManualMpiAllocationAvailable(['i002:1'])).toBe(false);
  });

  it('disables the shared desktop/mobile dialog when capacity is unknown or exceeds the two-slot reserve', () => {
    const onConfirm = vi.fn();
    const props = {
      open: true,
      isVerifying: false,
      error: null,
      canViewNodeCpuUsage: true,
      nodeCpuUsageItems: [] as NodeCpuUsageItem[],
      onOpenChange: vi.fn(),
      onConfirm,
    };
    const view = render(<PreRunReviewDialog {...props} />);
    const submitButton = view.container.ownerDocument.querySelector<HTMLButtonElement>('button[type="submit"]');
    expect(submitButton?.disabled).toBe(true);

    view.rerender(<PreRunReviewDialog {...props} nodeCpuUsageItems={[{
      ...node, reservedCpus: 0, availableCpuSlots: 10,
    }]} />);
    const slotInput = view.container.ownerDocument.querySelector<HTMLInputElement>('#run-job-mpi-slot-1');
    expect(slotInput?.max).toBe('8');
    fireEvent.change(slotInput as HTMLInputElement, { target: { value: '9' } });
    expect(submitButton?.disabled).toBe(true);
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
