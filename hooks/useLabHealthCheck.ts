'use client';

import { useCallback, useState } from 'react';
import { useMutation } from '@tanstack/react-query';

import { getLabHealth } from '@/lib/api/health';

export type LabHealthStatus = 'unchecked' | 'healthy' | 'needs-attention';

export interface LabHealthCheckState {
  status: LabHealthStatus;
  isChecking: boolean;
  check: () => void;
}

export function useLabHealthCheck(): LabHealthCheckState {
  const [status, setStatus] = useState<LabHealthStatus>('unchecked');
  const healthCheck = useMutation({
    mutationFn: getLabHealth,
    onSuccess: () => setStatus('healthy'),
    onError: () => setStatus('needs-attention'),
  });
  const { mutate } = healthCheck;

  const check = useCallback(() => {
    mutate();
  }, [mutate]);

  return {
    status,
    isChecking: healthCheck.isPending,
    check,
  };
}
