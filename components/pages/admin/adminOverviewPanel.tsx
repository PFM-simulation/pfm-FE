'use client';

import { NodeMonitoringPanel } from '@/components/node-monitoring/NodeMonitoringPanel';
import { AdminSystemStatusPanel } from '@/components/pages/admin/adminSystemStatusPanel';
import type { NodeMonitoringReadState } from '@/hooks/useNodeMonitoringQueries';
import type {
  SystemHealthResponse,
  SystemReadyResponse,
} from '@/lib/api/admin';
import type {
  NodeCountResponse,
  NodeCpuUsageResponse,
} from '@/lib/api/nodeMonitoring';

interface AdminSystemStatusState {
  health: {
    data?: SystemHealthResponse;
    error: unknown;
    isError: boolean;
    isLoading: boolean;
  };
  ready: {
    data?: SystemReadyResponse;
    error: unknown;
    isError: boolean;
    isLoading: boolean;
  };
  isRefreshing: boolean;
  onRefresh: () => void;
}

interface AdminOverviewPanelProps {
  count: NodeMonitoringReadState<NodeCountResponse>;
  cpuUsage: NodeMonitoringReadState<NodeCpuUsageResponse>;
  isRefreshing: boolean;
  onRefresh: () => void;
  systemStatus?: AdminSystemStatusState;
}

export function AdminOverviewPanel({
  count,
  cpuUsage,
  isRefreshing,
  onRefresh,
  systemStatus,
}: AdminOverviewPanelProps) {
  return (
    <div className="space-y-6">
      {systemStatus && (
        <AdminSystemStatusPanel
          health={systemStatus.health}
          ready={systemStatus.ready}
          isRefreshing={systemStatus.isRefreshing}
          onRefresh={systemStatus.onRefresh}
        />
      )}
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
