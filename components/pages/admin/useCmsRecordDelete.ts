'use client';

import { useCallback, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import { deleteCmsRecord } from '@/lib/api/cms';
import { invalidateCmsRecordFamily } from '@/hooks/useCmsQueries';

export type DeletableCmsContentView = 'members' | 'alumni' | 'popups';

export interface CmsRecordDeleteState {
  pendingId: number | null;
  error: unknown | null;
}

const createInitialDeleteStates = (): Record<DeletableCmsContentView, CmsRecordDeleteState> => ({
  members: { pendingId: null, error: null },
  alumni: { pendingId: null, error: null },
  popups: { pendingId: null, error: null },
});

export function useCmsRecordDelete() {
  const queryClient = useQueryClient();
  const [deleteStates, setDeleteStates] = useState(createInitialDeleteStates);
  const pendingDeleteIdsRef = useRef<Record<DeletableCmsContentView, number | null>>({
    members: null,
    alumni: null,
    popups: null,
  });

  const deleteRecord = useCallback(async (
    resourceName: DeletableCmsContentView,
    id: number,
  ) => {
    if (pendingDeleteIdsRef.current[resourceName] !== null) return;

    pendingDeleteIdsRef.current[resourceName] = id;
    setDeleteStates(previous => ({
      ...previous,
      [resourceName]: { pendingId: id, error: null },
    }));

    try {
      await deleteCmsRecord(resourceName, id);
      await invalidateCmsRecordFamily(queryClient, resourceName);
    } catch (error) {
      setDeleteStates(previous => ({
        ...previous,
        [resourceName]: { pendingId: null, error },
      }));
    } finally {
      if (pendingDeleteIdsRef.current[resourceName] === id) {
        pendingDeleteIdsRef.current[resourceName] = null;
        setDeleteStates(previous => ({
          ...previous,
          [resourceName]: {
            ...previous[resourceName],
            pendingId: null,
          },
        }));
      }
    }
  }, [queryClient]);

  const canDeleteRecord = useCallback((resourceName: DeletableCmsContentView) => (
    pendingDeleteIdsRef.current[resourceName] === null
  ), []);

  return { canDeleteRecord, deleteRecord, deleteStates };
}
