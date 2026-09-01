'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import {
  buildNodeMonitoringQueryKeys,
  getNodeCount,
  getNodeCpuUsage,
  type NodeCountResponse,
  type NodeCpuUsageResponse,
} from '@/lib/api/nodeMonitoring';
import { subscribeNodeMonitoringEvents } from '@/lib/api/resourceEvents';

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
  const queryClient = useQueryClient();
  const [streamError, setStreamError] = useState<unknown>(null);
  const streamSnapshotRevisionRef = useRef(0);
  const countQuery = useQuery({
    queryKey: buildNodeMonitoringQueryKeys.count(),
    queryFn: async () => {
      const revisionAtStart = streamSnapshotRevisionRef.current;
      const response = await getNodeCount();
      if (revisionAtStart !== streamSnapshotRevisionRef.current) {
        return queryClient.getQueryData<NodeCountResponse>(
          buildNodeMonitoringQueryKeys.count(),
        ) ?? response;
      }
      return response;
    },
    enabled,
    staleTime: 0,
  });

  const cpuUsageQuery = useQuery({
    queryKey: buildNodeMonitoringQueryKeys.cpuUsage(),
    queryFn: async () => {
      const revisionAtStart = streamSnapshotRevisionRef.current;
      const response = await getNodeCpuUsage();
      if (revisionAtStart !== streamSnapshotRevisionRef.current) {
        return queryClient.getQueryData<NodeCpuUsageResponse>(
          buildNodeMonitoringQueryKeys.cpuUsage(),
        ) ?? response;
      }
      return response;
    },
    enabled,
    staleTime: 0,
  });

  useEffect(() => {
    if (!enabled) return undefined;

    const subscription = subscribeNodeMonitoringEvents({
      onEvent: event => {
        if (event.type === 'error') {
          setStreamError(event.data);
          return;
        }
        if (event.type === 'heartbeat') return;

        setStreamError(null);
        streamSnapshotRevisionRef.current += 1;
        queryClient.setQueryData<NodeCountResponse>(
          buildNodeMonitoringQueryKeys.count(),
          event.data.count,
        );
        queryClient.setQueryData<NodeCpuUsageResponse>(
          buildNodeMonitoringQueryKeys.cpuUsage(),
          event.data.cpuUsage,
        );
      },
      onConnectionStateChange: snapshot => {
        if (snapshot.state === 'open') setStreamError(null);
      },
      onError: setStreamError,
    });

    return () => subscription.cleanup();
  }, [enabled, queryClient]);

  const { refetch: refetchCount } = countQuery;
  const { refetch: refetchCpuUsage } = cpuUsageQuery;

  const refetchAll = useCallback(() => {
    void Promise.all([
      refetchCount(),
      refetchCpuUsage(),
    ]);
  }, [refetchCount, refetchCpuUsage]);

  const activeStreamError = enabled ? streamError : null;
  const countError = countQuery.error ?? activeStreamError;
  const cpuUsageError = cpuUsageQuery.error ?? activeStreamError;

  return {
    count: {
      data: countQuery.data,
      error: countError,
      isError: countQuery.isError || activeStreamError !== null,
      isLoading: countQuery.isLoading,
      isFetching: countQuery.isFetching,
    },
    cpuUsage: {
      data: cpuUsageQuery.data,
      error: cpuUsageError,
      isError: cpuUsageQuery.isError || activeStreamError !== null,
      isLoading: cpuUsageQuery.isLoading,
      isFetching: cpuUsageQuery.isFetching,
    },
    isRefreshing: countQuery.isFetching || cpuUsageQuery.isFetching,
    refetchAll,
  };
}
