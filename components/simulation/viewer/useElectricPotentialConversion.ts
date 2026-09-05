'use client';

import { useEffect, useRef, useState } from 'react';

import {
  ELECTRIC_POTENTIAL_FIELD,
  ELECTRIC_POTENTIAL_SOURCE_FIELD,
  runElectricPotentialAnalysis,
} from './electricPotentialSource';
import { useVtkRequestCache } from './VtkRequestCache';

export interface ElectricPotentialConversionEvent {
  paneIndex: number;
  resultId: string;
  timestep: number;
  status: 'processing' | 'completed' | 'idle' | 'restore' | 'activate-cached';
}

interface UseElectricPotentialConversionOptions {
  resultId: string | null;
  timestep: number | null;
  fieldsAvailable: string[];
  paneIndex: number;
  isElectricPotentialActive: boolean;
  onConversionStateChange: (event: ElectricPotentialConversionEvent) => void;
  onError: (error: unknown) => void;
}

interface ActiveConversion {
  identity: Omit<ElectricPotentialConversionEvent, 'status'>;
  controller: AbortController;
  hasStartedProcessing: boolean;
}

interface ElectricPotentialConversionController {
  isRunning: boolean;
  isDisabled: boolean;
  /** Returns true only if this operation still owns the current selection on completion. */
  toggleConversion: () => Promise<boolean>;
}

/** Owns one conversion across cache lookup and analysis; late work cannot change a new selection. */
export function useElectricPotentialConversion(
  options: UseElectricPotentialConversionOptions,
): ElectricPotentialConversionController {
  const { paneIndex, resultId, timestep } = options;
  const requestCache = useVtkRequestCache();
  const optionsRef = useRef(options);
  const activeRequestRef = useRef<ActiveConversion | null>(null);
  const isMountedRef = useRef(false);
  const [isRunning, setIsRunning] = useState(false);
  optionsRef.current = options;

  useEffect(() => {
    isMountedRef.current = true;
    setIsRunning(false);

    return () => {
      isMountedRef.current = false;
      const activeRequest = activeRequestRef.current;
      activeRequestRef.current = null;
      activeRequest?.controller.abort();
      if (activeRequest?.hasStartedProcessing) {
        optionsRef.current.onConversionStateChange({ ...activeRequest.identity, status: 'idle' });
      }
    };
  }, [paneIndex, resultId, timestep]);

  const hasSourceField = options.fieldsAvailable.includes(ELECTRIC_POTENTIAL_SOURCE_FIELD);
  const isDisabled = !resultId || timestep === null || isRunning
    || (!options.isElectricPotentialActive && !hasSourceField);

  const toggleConversion = async (): Promise<boolean> => {
    const current = optionsRef.current;
    if (
      !isMountedRef.current
      || activeRequestRef.current
      || !current.resultId
      || current.timestep === null
      || (!current.isElectricPotentialActive
        && !current.fieldsAvailable.includes(ELECTRIC_POTENTIAL_SOURCE_FIELD))
    ) return false;

    const identity = {
      paneIndex: current.paneIndex,
      resultId: current.resultId,
      timestep: current.timestep,
    };
    if (current.isElectricPotentialActive) {
      current.onConversionStateChange({ ...identity, status: 'restore' });
      return true;
    }

    // The ref is the synchronous lock: React state alone cannot prevent same-tick clicks.
    const request: ActiveConversion = {
      identity,
      controller: new AbortController(),
      hasStartedProcessing: false,
    };
    activeRequestRef.current = request;
    setIsRunning(true);
    const isCurrentRequest = (): boolean => {
      const latest = optionsRef.current;
      return isMountedRef.current
        && activeRequestRef.current === request
        && !request.controller.signal.aborted
        && latest.paneIndex === identity.paneIndex
        && latest.resultId === identity.resultId
        && latest.timestep === identity.timestep;
    };

    try {
      let hasCachedContent = false;
      try {
        hasCachedContent = await requestCache.hasContentAsync(
          identity.resultId, ELECTRIC_POTENTIAL_FIELD, identity.timestep, true,
        );
      } catch {
        // Persistent cache is optional. Fall through to the existing server reuse/create contract.
      }
      if (!isCurrentRequest()) return false;

      if (hasCachedContent) {
        optionsRef.current.onConversionStateChange({ ...identity, status: 'activate-cached' });
        return true;
      }

      request.hasStartedProcessing = true;
      optionsRef.current.onConversionStateChange({ ...identity, status: 'processing' });
      await runElectricPotentialAnalysis(identity.resultId, identity.timestep, {
        priority: 'high',
        signal: request.controller.signal,
      });
      if (!isCurrentRequest()) return false;

      optionsRef.current.onConversionStateChange({ ...identity, status: 'completed' });
      return true;
    } catch (error) {
      if (!isCurrentRequest()) return false;
      optionsRef.current.onConversionStateChange({ ...identity, status: 'idle' });
      optionsRef.current.onError(error);
      return true;
    } finally {
      // An older operation must never release a newer operation's lock/loading state.
      if (activeRequestRef.current === request) {
        activeRequestRef.current = null;
        if (isMountedRef.current) setIsRunning(false);
      }
    }
  };

  return { isRunning, isDisabled, toggleConversion };
}
