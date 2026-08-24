'use client';

import { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { normalizeApiError } from '@/lib/api/errors';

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

interface ActiveElectricPotentialRequest {
  paneIndex: number;
  resultId: string;
  timestep: number;
  generation: number;
  controller: AbortController;
}

interface ElectricPotentialPanelProps {
  resultId: string | null;
  timestep: number | null;
  fieldsAvailable: string[];
  paneIndex: number;
  isElectricPotentialActive: boolean;
  onConversionStateChange: (event: ElectricPotentialConversionEvent) => void;
}

export function ElectricPotentialPanel({
  resultId,
  timestep,
  fieldsAvailable,
  paneIndex,
  isElectricPotentialActive,
  onConversionStateChange,
}: ElectricPotentialPanelProps) {
  const { t } = useOptionalLanguage();
  const { toast } = useToast();
  const requestCache = useVtkRequestCache();
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const onConversionStateChangeRef = useRef(onConversionStateChange);
  const currentIdentityRef = useRef({ paneIndex, resultId, timestep });
  const activeRequestRef = useRef<ActiveElectricPotentialRequest | null>(null);
  const requestGenerationRef = useRef(0);
  const [isRunning, setIsRunning] = useState(false);
  const hasSourceField = fieldsAvailable.includes(ELECTRIC_POTENTIAL_SOURCE_FIELD);
  onConversionStateChangeRef.current = onConversionStateChange;
  currentIdentityRef.current = { paneIndex, resultId, timestep };

  useEffect(() => {
    const activeRequest = activeRequestRef.current;
    if (
      !activeRequest
      || (
        activeRequest.paneIndex === paneIndex
        && activeRequest.resultId === resultId
        && activeRequest.timestep === timestep
      )
    ) return;

    requestGenerationRef.current += 1;
    activeRequestRef.current = null;
    activeRequest.controller.abort();
    setIsRunning(false);
    onConversionStateChangeRef.current({
      paneIndex: activeRequest.paneIndex,
      resultId: activeRequest.resultId,
      timestep: activeRequest.timestep,
      status: 'idle',
    });
  }, [paneIndex, resultId, timestep]);

  useEffect(() => () => {
    requestGenerationRef.current += 1;
    const activeRequest = activeRequestRef.current;
    activeRequestRef.current = null;
    activeRequest?.controller.abort();
    if (activeRequest) {
      onConversionStateChangeRef.current({
        paneIndex: activeRequest.paneIndex,
        resultId: activeRequest.resultId,
        timestep: activeRequest.timestep,
        status: 'idle',
      });
    }
  }, []);

  const toggleElectricPotential = async () => {
    if (
      !resultId
      || timestep === null
      || isRunning
      || activeRequestRef.current !== null
      || (!isElectricPotentialActive && !hasSourceField)
    ) return;

    const shouldRestoreFocus = document.activeElement === buttonRef.current;
    const request = { paneIndex, resultId, timestep };
    if (isElectricPotentialActive) {
      onConversionStateChangeRef.current({ ...request, status: 'restore' });
      return;
    }

    const generation = requestGenerationRef.current + 1;
    requestGenerationRef.current = generation;
    const controller = new AbortController();
    activeRequestRef.current?.controller.abort();
    const activeRequest: ActiveElectricPotentialRequest = {
      ...request,
      generation,
      controller,
    };
    activeRequestRef.current = activeRequest;
    const isCurrentRequest = () => (
      activeRequestRef.current === activeRequest
      && requestGenerationRef.current === generation
      && currentIdentityRef.current.paneIndex === activeRequest.paneIndex
      && currentIdentityRef.current.resultId === activeRequest.resultId
      && currentIdentityRef.current.timestep === activeRequest.timestep
    );
    setIsRunning(true);

    try {
      const hasCachedContent = await requestCache.hasContentAsync(
        resultId,
        ELECTRIC_POTENTIAL_FIELD,
        timestep,
        true,
      );
      if (!isCurrentRequest()) return;
      if (hasCachedContent) {
        onConversionStateChangeRef.current({ ...request, status: 'activate-cached' });
        return;
      }

      onConversionStateChangeRef.current({ ...request, status: 'processing' });
      await runElectricPotentialAnalysis(resultId, timestep, {
        priority: 'high',
        signal: controller.signal,
      });
      if (!controller.signal.aborted && isCurrentRequest()) {
        onConversionStateChangeRef.current({ ...request, status: 'completed' });
      }
    } catch (error) {
      if (controller.signal.aborted || !isCurrentRequest()) return;
      onConversionStateChangeRef.current({ ...request, status: 'idle' });

      const normalized = normalizeApiError(error);
      toast({
        variant: 'destructive',
        title: t('simulation2.electricPotential.failed'),
        description: normalized.userMessage,
      });
    } finally {
      if (isCurrentRequest()) {
        activeRequestRef.current = null;
        setIsRunning(false);
        if (shouldRestoreFocus) {
          window.requestAnimationFrame(() => buttonRef.current?.focus());
        }
      }
    }
  };

  return (
    <div className="space-y-2">
      <Button
        ref={buttonRef}
        type="button"
        size="sm"
        className="h-9 w-full text-xs [@media(pointer:coarse)]:h-11"
        disabled={
          !resultId
          || timestep === null
          || isRunning
          || (!isElectricPotentialActive && !hasSourceField)
        }
        aria-busy={isRunning || undefined}
        onClick={() => void toggleElectricPotential()}
      >
        {isRunning ? (
          <Loader2
            className="mr-1.5 h-3.5 w-3.5 animate-spin motion-reduce:animate-none"
            aria-hidden="true"
          />
        ) : null}
        {t(isElectricPotentialActive
          ? 'simulation2.electricPotential.restorePreviousField'
          : 'simulation2.electricPotential.convert')}
      </Button>
      {isElectricPotentialActive ? (
        <p
          role="status"
          aria-live="polite"
          className="rounded-[var(--pfm-radius-control,0.5rem)] bg-[var(--pfm-primary-soft,#eff6ff)] px-3 py-2 text-xs text-[var(--pfm-primary,#1d4ed8)]"
        >
          {t('simulation2.electricPotential.loadedField')}{' '}
          <span className="font-mono font-semibold">{ELECTRIC_POTENTIAL_FIELD}</span>
        </p>
      ) : null}
    </div>
  );
}
