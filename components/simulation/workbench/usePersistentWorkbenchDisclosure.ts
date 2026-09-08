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
  enabled = true,
): [boolean, Dispatch<SetStateAction<boolean>>] {
  const [isOpen, setIsOpenState] = useState(defaultOpen);
  const [hydratedKey, setHydratedKey] = useState<WorkbenchDisclosureKey | null>(null);

  useEffect(() => {
    const persistedValue = enabled ? readWorkbenchDisclosurePreference(key) : null;
    setIsOpenState(persistedValue ?? defaultOpen);
    setHydratedKey(key);
  }, [defaultOpen, enabled, key]);

  useEffect(() => {
    if (!enabled || hydratedKey !== key) return;
    writeWorkbenchDisclosurePreference(key, isOpen);
  }, [enabled, hydratedKey, isOpen, key]);

  return [isOpen, setIsOpenState];
}
