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
  const requestControllerRef = useRef<AbortController | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const hasSourceField = fieldsAvailable.includes(ELECTRIC_POTENTIAL_SOURCE_FIELD);

  useEffect(() => () => requestControllerRef.current?.abort(), []);

  const toggleElectricPotential = async () => {
    if (
      !resultId
      || timestep === null
      || isRunning
      || (!isElectricPotentialActive && !hasSourceField)
    ) return;

    const shouldRestoreFocus = document.activeElement === buttonRef.current;
    const request = { paneIndex, resultId, timestep };
    if (isElectricPotentialActive) {
      onConversionStateChange({ ...request, status: 'restore' });
      return;
    }
    if (await requestCache.hasContentAsync(
      resultId,
      ELECTRIC_POTENTIAL_FIELD,
      timestep,
      true,
    )) {
      onConversionStateChange({ ...request, status: 'activate-cached' });
      return;
    }

    const controller = new AbortController();
    requestControllerRef.current?.abort();
    requestControllerRef.current = controller;
    setIsRunning(true);
    onConversionStateChange({ ...request, status: 'processing' });

    try {
      await runElectricPotentialAnalysis(resultId, timestep, {
        priority: 'high',
        signal: controller.signal,
      });
      if (!controller.signal.aborted) {
        onConversionStateChange({ ...request, status: 'completed' });
      }
    } catch (error) {
      onConversionStateChange({ ...request, status: 'idle' });
      if (controller.signal.aborted) return;

      const normalized = normalizeApiError(error);
      toast({
        variant: 'destructive',
        title: t('simulation2.electricPotential.failed'),
        description: normalized.userMessage,
      });
    } finally {
      if (requestControllerRef.current === controller) {
        requestControllerRef.current = null;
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
