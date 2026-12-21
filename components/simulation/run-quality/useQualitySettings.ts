'use client';
import { useEffect, useRef, useState } from 'react';
import { getRunQualitySettings, saveRunQualitySettings, type RunQualitySettings } from '@/lib/api/runQuality';
export function useQualitySettings(resultId: string) {
  const [value, setValue] = useState<RunQualitySettings | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const lifetime = useRef<AbortController | null>(null);
  useEffect(() => {
    const controller = new AbortController(); lifetime.current = controller;
    setValue(null); setError(null); setSaved(false);
    void getRunQualitySettings(resultId, controller.signal).then(next => {
      if (!controller.signal.aborted) setValue(next);
    }).catch(reason => { if (!controller.signal.aborted) setError(reason); });
    return () => controller.abort();
  }, [resultId]);
  const save = async (next: RunQualitySettings) => {
    const signal = lifetime.current?.signal;
    setSaving(true); setError(null); setSaved(false);
    try {
      const accepted = await saveRunQualitySettings(resultId, next, signal);
      if (!signal?.aborted) { setValue(accepted); setSaved(true); }
    } catch (reason) { if (!signal?.aborted) setError(reason); }
    finally { if (!signal?.aborted) setSaving(false); }
  };
  return {value, error, saving, saved, save};
}
