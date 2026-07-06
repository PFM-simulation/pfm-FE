'use client';

import { useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';

import {
  buildNodeMonitoringQueryKeys,
  getNodeCount,
  getNodeCpuUsage,
  NODE_MONITORING_REFETCH_INTERVAL_MS,
  type NodeCountResponse,
  type NodeCpuUsageResponse,
} from '@/lib/api/nodeMonitoring';

export interface NodeMonitoringReadState<TData> {
  data?: TData;
  error: unknown;
  isError: boolean;
  isLoading: boolean;
  isFetching: boolean;
}

export interface NodeMonitoringQueries {
  count: NodeMonitoringReadState<NodeCountResponse>;
  cpuUsage: NodeMonitoringReadState<NodeCpuUsageResponse>;
  isRefreshing: boolean;
  refetchAll: () => void;
}

export function useNodeMonitoringQueries(enabled: boolean): NodeMonitoringQueries {
  const countQuery = useQuery({
    queryKey: buildNodeMonitoringQueryKeys.count(),
    queryFn: getNodeCount,
    enabled,
    staleTime: NODE_MONITORING_REFETCH_INTERVAL_MS,
    refetchInterval: enabled ? NODE_MONITORING_REFETCH_INTERVAL_MS : false,
  });

  const cpuUsageQuery = useQuery({
    queryKey: buildNodeMonitoringQueryKeys.cpuUsage(),
    queryFn: getNodeCpuUsage,
    enabled,
    staleTime: NODE_MONITORING_REFETCH_INTERVAL_MS,
    refetchInterval: enabled ? NODE_MONITORING_REFETCH_INTERVAL_MS : false,
  });

  const { refetch: refetchCount } = countQuery;
  const { refetch: refetchCpuUsage } = cpuUsageQuery;

  const refetchAll = useCallback(() => {
    void Promise.all([
      refetchCount(),
      refetchCpuUsage(),
    ]);
  }, [refetchCount, refetchCpuUsage]);

  return {
    count: {
      data: countQuery.data,
      error: countQuery.error,
      isError: countQuery.isError,
      isLoading: countQuery.isLoading,
      isFetching: countQuery.isFetching,
    },
    cpuUsage: {
      data: cpuUsageQuery.data,
      error: cpuUsageQuery.error,
      isError: cpuUsageQuery.isError,
      isLoading: cpuUsageQuery.isLoading,
      isFetching: cpuUsageQuery.isFetching,
    },
    isRefreshing: countQuery.isFetching || cpuUsageQuery.isFetching,
    refetchAll,
  };
}
