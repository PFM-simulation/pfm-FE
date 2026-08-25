'use client';

import type { Dispatch, SetStateAction } from 'react';
import { useEffect, useState } from 'react';

import {
  readWorkbenchDisclosurePreference,
  type WorkbenchDisclosureKey,
  writeWorkbenchDisclosurePreference,
} from './workbenchPreferencesStorage';

/** Owns one disclosure state and restores its last browser-local value after hydration. */
export function usePersistentWorkbenchDisclosure(
  key: WorkbenchDisclosureKey,
  defaultOpen: boolean,
): [boolean, Dispatch<SetStateAction<boolean>>] {
  const [isOpen, setIsOpenState] = useState(defaultOpen);
  const [hydratedKey, setHydratedKey] = useState<WorkbenchDisclosureKey | null>(null);

  useEffect(() => {
    const persistedValue = readWorkbenchDisclosurePreference(key);
    setIsOpenState(persistedValue ?? defaultOpen);
    setHydratedKey(key);
  }, [defaultOpen, key]);

  useEffect(() => {
    if (hydratedKey !== key) return;
    writeWorkbenchDisclosurePreference(key, isOpen);
  }, [hydratedKey, isOpen, key]);

  return [isOpen, setIsOpenState];
}
