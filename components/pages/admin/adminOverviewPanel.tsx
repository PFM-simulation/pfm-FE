'use client';

import { NodeMonitoringPanel } from '@/components/node-monitoring/NodeMonitoringPanel';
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
}

export function AdminOverviewPanel({
  count,
  cpuUsage,
  isRefreshing,
  onRefresh,
}: AdminOverviewPanelProps) {
  return (
    <div className="space-y-6">
      <NodeMonitoringPanel
        count={count}
        cpuUsage={cpuUsage}
        isRefreshing={isRefreshing}
        onRefresh={onRefresh}
        title="System Node Monitoring"
        description="Monitor Lab Gateway worker node count and CPU usage."
      />
    </div>
  );
}
