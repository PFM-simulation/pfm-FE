'use client';

import { useEffect, useRef } from 'react';

interface UseVtkTimestepLoadFailureNotificationParams {
  currentTimestep: number | null;
  currentEntryStatus: 'loading' | 'ready' | 'error' | null;
  onFailure: (timestep: number) => void;
}

export function useVtkTimestepLoadFailureNotification({
  currentTimestep,
  currentEntryStatus,
  onFailure,
}: UseVtkTimestepLoadFailureNotificationParams) {
  const handledFailedTimestepRef = useRef<number | null>(null);

  useEffect(() => {
    if (currentEntryStatus !== 'error') {
      handledFailedTimestepRef.current = null;
      return;
    }
    if (currentTimestep === null) return;
    if (handledFailedTimestepRef.current === currentTimestep) return;

    handledFailedTimestepRef.current = currentTimestep;
    onFailure(currentTimestep);
  }, [currentEntryStatus, currentTimestep, onFailure]);
}
