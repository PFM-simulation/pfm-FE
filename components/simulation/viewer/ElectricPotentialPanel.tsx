'use client';

import { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { normalizeApiError } from '@/lib/api/errors';

import { runElectricPotentialAnalysis } from './electricPotentialSource';

interface ElectricPotentialPanelProps {
  resultId: string | null;
  timestep: number | null;
  onConverted: (timestep: number) => void;
}

export function ElectricPotentialPanel({
  resultId,
  timestep,
  onConverted,
}: ElectricPotentialPanelProps) {
  const { t } = useOptionalLanguage();
  const { toast } = useToast();
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const requestControllerRef = useRef<AbortController | null>(null);
  const [isRunning, setIsRunning] = useState(false);

  useEffect(() => () => requestControllerRef.current?.abort(), [resultId, timestep]);

  const convert = async () => {
    if (!resultId || timestep === null || isRunning) return;

    const shouldRestoreFocus = document.activeElement === buttonRef.current;
    const controller = new AbortController();
    requestControllerRef.current?.abort();
    requestControllerRef.current = controller;
    setIsRunning(true);

    try {
      await runElectricPotentialAnalysis(resultId, timestep, {
        priority: 'high',
        signal: controller.signal,
      });
      if (!controller.signal.aborted) onConverted(timestep);
    } catch (error) {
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
    <Button
      ref={buttonRef}
      type="button"
      size="sm"
      className="h-9 w-full text-xs [@media(pointer:coarse)]:h-11"
      disabled={!resultId || timestep === null || isRunning}
      aria-busy={isRunning || undefined}
      onClick={() => void convert()}
    >
      {isRunning ? (
        <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
      ) : null}
      {t('simulation2.electricPotential.convert')}
    </Button>
  );
}
