import { apiRequest } from '../apiClient';

export interface NodeCountResponse {
  totalNodes: number;
  checkedAt: string;
}

export interface NodeCpuUsageItem {
  node: string;
  totalCpus: number;
  reservedCpus: number;
  usableCpus: number;
  availableCpuSlots: number;
  loadAverage1m: number;
  loadAverage5m: number;
  loadAverage15m: number;
  cpuUsagePercent: number | null;
}

export interface NodeCpuUsageResponse {
  totalNodes: number;
  checkedAt: string;
  reservedCpusPerNode: number;
  nodes: NodeCpuUsageItem[];
}

export type NodeMonitoringRole = 'user' | 'admin' | 'kmu_cmsl';

export const NODE_MONITORING_REFETCH_INTERVAL_MS = 15_000;

export const buildNodeMonitoringQueryKeys = {
  root: ['pfm', 'v2', 'nodeMonitoring'] as const,
  count: () => ['pfm', 'v2', 'nodeMonitoring', 'count'] as const,
  cpuUsage: () => ['pfm', 'v2', 'nodeMonitoring', 'cpuUsage'] as const,
};

export function canAccessNodeMonitoring(role: string | null | undefined): role is NodeMonitoringRole {
  return role === 'user' || role === 'admin' || role === 'kmu_cmsl';
}

export function getNodeCount(): Promise<NodeCountResponse> {
  return apiRequest<NodeCountResponse>('/api/v1/admin/nodes/count');
}

export function getNodeCpuUsage(): Promise<NodeCpuUsageResponse> {
  return apiRequest<NodeCpuUsageResponse>('/api/v1/admin/nodes/cpu-usage');
}
