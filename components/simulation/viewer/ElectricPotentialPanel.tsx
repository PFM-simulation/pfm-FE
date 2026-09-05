'use client';

import { useRef } from 'react';
import { Loader2 } from 'lucide-react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { normalizeApiError } from '@/lib/api/errors';

import { ELECTRIC_POTENTIAL_FIELD } from './electricPotentialSource';
import {
  useElectricPotentialConversion,
  type ElectricPotentialConversionEvent,
} from './useElectricPotentialConversion';

export type { ElectricPotentialConversionEvent } from './useElectricPotentialConversion';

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
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const { isRunning, isDisabled, toggleConversion } = useElectricPotentialConversion({
    resultId,
    timestep,
    fieldsAvailable,
    paneIndex,
    isElectricPotentialActive,
    onConversionStateChange,
    onError: error => {
      const normalized = normalizeApiError(error);
      toast({
        variant: 'destructive',
        title: t('simulation2.electricPotential.failed'),
        description: normalized.userMessage,
      });
    },
  });

  const toggleElectricPotential = async (): Promise<void> => {
    const button = buttonRef.current;
    const shouldRestoreFocus = document.activeElement === button;
    const isCurrentOperation = await toggleConversion();
    if (shouldRestoreFocus && isCurrentOperation) {
      window.requestAnimationFrame(() => {
        if (button?.isConnected && buttonRef.current === button) button.focus();
      });
    }
  };

  return (
    <div className="space-y-2">
      <Button
        ref={buttonRef}
        type="button"
        size="sm"
        className="h-9 w-full text-xs [@media(pointer:coarse)]:h-11"
        disabled={isDisabled}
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
