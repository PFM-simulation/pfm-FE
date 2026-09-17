'use client';

import { NodeMonitoringPanel } from '@/components/node-monitoring/NodeMonitoringPanel';
import type { LabHealthStatus } from '@/hooks/useLabHealthCheck';
import type { NodeMonitoringReadState } from '@/hooks/useNodeMonitoringQueries';
import type {
  NodeCountResponse,
  NodeCpuUsageResponse,
} from '@/lib/api/nodeMonitoring';

interface AdminOverviewPanelProps {
  count: NodeMonitoringReadState<NodeCountResponse>;
  cpuUsage: NodeMonitoringReadState<NodeCpuUsageResponse>;
  isRefreshing: boolean;
  onRefresh: () => void;
  healthStatus: LabHealthStatus;
}

export function AdminOverviewPanel({
  count,
  cpuUsage,
  isRefreshing,
  onRefresh,
  healthStatus,
}: AdminOverviewPanelProps) {
  return (
    <div className="space-y-6">
      <NodeMonitoringPanel
        count={count}
        cpuUsage={cpuUsage}
        isRefreshing={isRefreshing}
        onRefresh={onRefresh}
        healthStatus={healthStatus}
        mobileListDensity="compact"
        showRefresh={false}
        title="System Node Monitoring"
        description="Monitor Lab Gateway worker node count and CPU usage."
      />
    </div>
  );
}
