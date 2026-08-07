'use client';

import { useEffect, useId, useState } from 'react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface TimestepCacheSavingControlsProps {
  interval: number;
  multiplier: number;
  maxMultiplier: number;
  disabled?: boolean;
  onIntervalChange: (interval: number) => void;
  onMultiplierChange: (multiplier: number) => void;
}

function parseIntegerDraft(value: string, minimum: number): number | null {
  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) return null;

  const parsed = Number(normalized);
  if (!Number.isSafeInteger(parsed) || parsed < minimum) return null;
  return parsed;
}

export function TimestepCacheSavingControls({
  interval,
  multiplier,
  maxMultiplier,
  disabled = false,
  onIntervalChange,
  onMultiplierChange,
}: TimestepCacheSavingControlsProps) {
  const { t } = useOptionalLanguage();
  const controlIdPrefix = useId();
  const [intervalDraft, setIntervalDraft] = useState(String(interval));
  const [multiplierDraft, setMultiplierDraft] = useState(String(multiplier));
  const [intervalError, setIntervalError] = useState<string | null>(null);
  const [multiplierError, setMultiplierError] = useState<string | null>(null);
  const [capacityNotice, setCapacityNotice] = useState<string | null>(null);

  useEffect(() => {
    setIntervalDraft(String(interval));
  }, [interval]);

  useEffect(() => {
    setMultiplierDraft(String(multiplier));
  }, [multiplier]);

  const commitInterval = () => {
    const parsed = parseIntegerDraft(intervalDraft, 1);
    if (parsed === null) {
      setIntervalError(t('simulation2.vtk.cacheIntervalInvalid'));
      return;
    }

    setIntervalError(null);
    setIntervalDraft(String(parsed));
    onIntervalChange(parsed);
  };

  const commitMultiplier = () => {
    const parsed = parseIntegerDraft(multiplierDraft, 0);
    if (parsed === null) {
      setCapacityNotice(null);
      setMultiplierError(t('simulation2.vtk.cacheMultiplierInvalid'));
      return;
    }

    const boundedMultiplier = Math.min(parsed, maxMultiplier);
    setMultiplierError(null);
    setMultiplierDraft(String(boundedMultiplier));
    onMultiplierChange(boundedMultiplier);
    setCapacityNotice(parsed > maxMultiplier
      ? t('simulation2.vtk.cacheMultiplierLimited').replace(
        '{max}',
        String(maxMultiplier),
      )
      : null);
  };

  const resetDraft = (
    field: 'interval' | 'multiplier',
  ) => {
    if (field === 'interval') {
      setIntervalDraft(String(interval));
      setIntervalError(null);
      return;
    }

    setMultiplierDraft(String(multiplier));
    setMultiplierError(null);
    setCapacityNotice(null);
  };

  const intervalErrorId = `${controlIdPrefix}-cache-interval-error`;
  const multiplierFeedbackId = `${controlIdPrefix}-cache-multiplier-feedback`;

  return (
    <section
      className="space-y-2 rounded-[var(--pfm-radius-control,8px)] bg-[var(--pfm-surface-subtle,#f7f9fc)] p-2"
      aria-label={t('simulation2.vtk.cacheSaving')}
    >
      <div className="text-xs font-semibold text-[var(--pfm-text-muted,#5d6b7c)]">
        {t('simulation2.vtk.cacheSaving')}
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_5rem] items-center gap-2">
        <Label
          htmlFor={`${controlIdPrefix}-cache-interval`}
          className="text-xs text-[var(--pfm-text-muted,#5d6b7c)]"
        >
          {t('simulation2.vtk.cacheInterval')}
        </Label>
        <Input
          id={`${controlIdPrefix}-cache-interval`}
          name="timestepCacheInterval"
          type="number"
          min={1}
          step={1}
          inputMode="numeric"
          value={intervalDraft}
          disabled={disabled}
          aria-invalid={intervalError ? true : undefined}
          aria-describedby={intervalError ? intervalErrorId : undefined}
          className="h-9 rounded-[var(--pfm-radius-control,8px)] px-2 text-xs font-mono [@media(pointer:coarse)]:h-11"
          onChange={event => {
            setIntervalDraft(event.target.value);
            setIntervalError(null);
          }}
          onBlur={commitInterval}
          onKeyDown={event => {
            if (event.key === 'Enter') {
              event.preventDefault();
              commitInterval();
            } else if (event.key === 'Escape') {
              resetDraft('interval');
            }
          }}
        />
      </div>
      {intervalError && (
        <p id={intervalErrorId} role="alert" className="text-xs font-medium text-destructive">
          {intervalError}
        </p>
      )}
      <div className="grid grid-cols-[minmax(0,1fr)_5rem] items-center gap-2">
        <Label
          htmlFor={`${controlIdPrefix}-cache-multiplier`}
          className="text-xs text-[var(--pfm-text-muted,#5d6b7c)]"
        >
          {t('simulation2.vtk.cacheMultiplier')}
        </Label>
        <Input
          id={`${controlIdPrefix}-cache-multiplier`}
          name="timestepCacheMultiplier"
          type="number"
          min={0}
          max={maxMultiplier}
          step={1}
          inputMode="numeric"
          value={multiplierDraft}
          disabled={disabled}
          aria-invalid={multiplierError ? true : undefined}
          aria-describedby={multiplierError || capacityNotice ? multiplierFeedbackId : undefined}
          className="h-9 rounded-[var(--pfm-radius-control,8px)] px-2 text-xs font-mono [@media(pointer:coarse)]:h-11"
          onChange={event => {
            setMultiplierDraft(event.target.value);
            setMultiplierError(null);
            setCapacityNotice(null);
          }}
          onBlur={commitMultiplier}
          onKeyDown={event => {
            if (event.key === 'Enter') {
              event.preventDefault();
              commitMultiplier();
            } else if (event.key === 'Escape') {
              resetDraft('multiplier');
            }
          }}
        />
      </div>
      {(multiplierError || capacityNotice) && (
        <p
          id={multiplierFeedbackId}
          role={multiplierError ? 'alert' : 'status'}
          className={multiplierError
            ? 'text-xs font-medium text-destructive'
            : 'text-xs text-[var(--pfm-status-warning,#a15c07)]'}
        >
          {multiplierError ?? capacityNotice}
        </p>
      )}
      <p className="text-[11px] leading-4 text-[var(--pfm-text-muted,#5d6b7c)]">
        {t('simulation2.vtk.cacheSavingHint')
          .replace('{interval}', String(interval))
          .replace('{multiplier}', String(multiplier))
          .replace('{max}', String(maxMultiplier))}
      </p>
    </section>
  );
}
