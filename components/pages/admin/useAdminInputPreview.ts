'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';

import { formatAdminError } from '@/components/pages/admin/adminSharedPresenters';
import { useToast } from '@/hooks/use-toast';
import { type InputPreview, getSimulationInputPreview } from '@/lib/api/admin';
import { ApiError } from '@/lib/apiClient';

interface InputPreviewRequest {
  simulationId: string;
  requestId: symbol;
}

interface InputPreviewSnapshot {
  simulationId: string;
  data: InputPreview;
}

function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError || (
    !!error
    && typeof error === 'object'
    && 'code' in error
    && 'status' in error
  );
}

export function useAdminInputPreview(selectedSimulationId: string) {
  const { toast } = useToast();
  const [snapshot, setSnapshot] = useState<InputPreviewSnapshot | null>(null);
  const requestRef = useRef<InputPreviewRequest | null>(null);
  const selectionRef = useRef(selectedSimulationId);

  const mutation = useMutation({
    mutationFn: ({ simulationId }: InputPreviewRequest) => getSimulationInputPreview(simulationId),
    onSuccess: (preview, request) => {
      if (
        requestRef.current?.requestId !== request.requestId
        || selectionRef.current !== request.simulationId
      ) return;

      requestRef.current = null;
      setSnapshot({ simulationId: request.simulationId, data: preview });
    },
    onError: (error, request) => {
      if (
        requestRef.current?.requestId !== request.requestId
        || selectionRef.current !== request.simulationId
      ) return;

      requestRef.current = null;
      const isNotExecutable = isApiError(error) && error.status === 409;
      toast({
        title: isNotExecutable ? 'Input preview unavailable' : 'Input preview failed',
        description: isNotExecutable
          ? 'The simulation is not executable yet.'
          : formatAdminError(error),
        variant: 'destructive',
      });
    },
  });
  const resetMutation = mutation.reset;

  useLayoutEffect(() => {
    selectionRef.current = selectedSimulationId;
    requestRef.current = null;
    setSnapshot(null);
    resetMutation();
  }, [selectedSimulationId, resetMutation]);

  useEffect(() => () => {
    requestRef.current = null;
  }, []);

  const load = (simulationId: string) => {
    if (
      requestRef.current !== null
      || selectionRef.current !== simulationId
    ) return;

    const request: InputPreviewRequest = {
      simulationId,
      requestId: Symbol(`admin-input-preview:${simulationId}`),
    };
    requestRef.current = request;
    mutation.mutate(request);
  };

  const ownsMutationState = mutation.variables?.simulationId === selectedSimulationId;

  return {
    data: snapshot?.simulationId === selectedSimulationId ? snapshot.data : null,
    error: ownsMutationState ? mutation.error : null,
    isError: ownsMutationState && mutation.isError,
    isPending: ownsMutationState && mutation.isPending,
    load,
  };
}
