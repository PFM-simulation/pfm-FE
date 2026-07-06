'use client';

import { NodeMonitoringPanel } from '@/components/node-monitoring/NodeMonitoringPanel';
import { useNodeMonitoringQueries } from '@/hooks/useNodeMonitoringQueries';

interface NodeMonitoringQueryPanelProps {
  enabled: boolean;
  title?: string;
  description?: string;
}

export function NodeMonitoringQueryPanel({
  enabled,
  title,
  description,
}: NodeMonitoringQueryPanelProps) {
  const nodeMonitoringQueries = useNodeMonitoringQueries(enabled);

  return (
    <NodeMonitoringPanel
      count={nodeMonitoringQueries.count}
      cpuUsage={nodeMonitoringQueries.cpuUsage}
      isRefreshing={nodeMonitoringQueries.isRefreshing}
      onRefresh={nodeMonitoringQueries.refetchAll}
      title={title}
      description={description}
    />
  );
}
