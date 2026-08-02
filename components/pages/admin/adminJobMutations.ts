import { useMutation, useQueryClient } from '@tanstack/react-query';

import { useToast } from '@/hooks/use-toast';
import { formatApiError } from '@/lib/api/errors';
import {
  buildAdminQueryKeys,
  cancelJob,
  getJob,
  listJobEvents,
} from '@/lib/api/admin';

const ADMIN_CACHE_ONLY_SYNC = { sync: false } as const;
const ADMIN_LAB_SYNC = { sync: true } as const;

interface UseSyncAdminJobMutationOptions {
  selectedSimulationId: string;
}

export function useSyncAdminJobMutation({
  selectedSimulationId,
}: UseSyncAdminJobMutationOptions) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (jobId: string) => {
      const [jobDetail, jobEvents] = await Promise.all([
        getJob(jobId, ADMIN_LAB_SYNC),
        listJobEvents(jobId, ADMIN_LAB_SYNC),
      ]);
      return { jobId, jobDetail, jobEvents };
    },
    onSuccess: async ({ jobId, jobDetail, jobEvents }) => {
      const simulationId = jobDetail.simulationId || selectedSimulationId;
      queryClient.setQueryData(buildAdminQueryKeys.jobDetail(jobId, ADMIN_CACHE_ONLY_SYNC), jobDetail);
      queryClient.setQueryData(buildAdminQueryKeys.jobEvents(jobId, ADMIN_CACHE_ONLY_SYNC), jobEvents);
      toast({ title: 'Job synchronized with Lab' });
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: buildAdminQueryKeys.jobs(simulationId, ADMIN_CACHE_ONLY_SYNC),
        }),
        queryClient.invalidateQueries({
          queryKey: buildAdminQueryKeys.simulationDetail(simulationId),
        }),
      ]);
    },
    onError: (error) => {
      toast({
        title: 'Lab sync failed',
        description: formatApiError(error),
        variant: 'destructive',
      });
    },
  });
}

interface UseCancelAdminJobMutationOptions {
  selectedSimulationId: string;
  onCancelled: () => void;
}

export function useCancelAdminJobMutation({
  selectedSimulationId,
  onCancelled,
}: UseCancelAdminJobMutationOptions) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: cancelJob,
    onSuccess: async (data, jobId) => {
      // stop_pending 은 Lab 의 종료 확인을 기다리는 상태라 즉시 취소 완료와 구분해 안내한다.
      toast({
        title: data.status === 'stop_pending'
          ? 'Job stop requested (awaiting Lab confirmation)'
          : 'Job cancellation requested',
      });
      onCancelled();
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: buildAdminQueryKeys.jobs(selectedSimulationId, ADMIN_CACHE_ONLY_SYNC),
        }),
        queryClient.invalidateQueries({
          queryKey: buildAdminQueryKeys.jobDetail(jobId, ADMIN_CACHE_ONLY_SYNC),
        }),
        queryClient.invalidateQueries({
          queryKey: buildAdminQueryKeys.jobEvents(jobId, ADMIN_CACHE_ONLY_SYNC),
        }),
        queryClient.invalidateQueries({
          queryKey: buildAdminQueryKeys.simulationDetail(selectedSimulationId),
        }),
        queryClient.invalidateQueries({
          queryKey: buildAdminQueryKeys.simulationResults(selectedSimulationId),
        }),
      ]);
    },
    onError: (error) => {
      toast({
        title: 'Job cancellation failed',
        description: formatApiError(error),
        variant: 'destructive',
      });
    },
  });
}
