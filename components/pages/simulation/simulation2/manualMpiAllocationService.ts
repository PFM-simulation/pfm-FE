import {
  getNodeCpuUsage,
  type NodeCpuUsageResponse,
} from '@/lib/api/nodeMonitoring';
import { getManualMpiAvailableSlots, getMpiSlotValidationError } from './mpiSlotCapacity';

/** Recheck every selected node against a fresh snapshot before creating a manual Job. */
export async function isManualMpiAllocationAvailable(mpiNodes: string[]): Promise<boolean> {
  let cpuUsage: NodeCpuUsageResponse;
  try {
    cpuUsage = await getNodeCpuUsage();
  } catch {
    return false;
  }
  if (!Array.isArray(cpuUsage.nodes)) return false;

  const nodesByName = new Map(cpuUsage.nodes.map(node => [node.node, node]));
  const selectedNodes = new Set<string>();

  return mpiNodes.length > 0 && mpiNodes.every(allocation => {
    const match = /^([^:]+):(\d+)$/.exec(allocation);
    if (!match || selectedNodes.has(match[1])) return false;
    selectedNodes.add(match[1]);

    return getMpiSlotValidationError(
      match[2],
      getManualMpiAvailableSlots(nodesByName.get(match[1])),
    ) === null;
  });
}
