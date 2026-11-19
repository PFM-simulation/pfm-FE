'use client';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { resolveResultAnalysisContext, type ResultRenderedFrame } from '@/lib/api/resultAnalysis';
import { getAuthSessionEpoch, subscribeAuthSessionChanged } from '@/lib/authSessionEvents';

/** Read immutable output-unit metadata once per owned result/field, never infer it from mesh spacing. */
export function useResultCoordinateUnit(sessionId: string | null, frame: ResultRenderedFrame | null): string | null {
  const epoch = useSyncExternalStore(subscribeAuthSessionChanged, getAuthSessionEpoch, getAuthSessionEpoch);
  const key = sessionId && frame ? `${epoch}:${sessionId}:${frame.resultId}:${frame.fieldName}:${frame.arrayAssociation}:${frame.component}` : null;
  const currentFrame = useRef(frame); currentFrame.current = frame;
  const [resolved, setResolved] = useState<{ key: string; unit: string | null } | null>(null);
  useEffect(() => {
    const selected = currentFrame.current;
    if (!key || !sessionId || !selected || resolved?.key === key) return;
    const controller = new AbortController();
    void resolveResultAnalysisContext(selected.resultId, {
      sessionId, fieldName: selected.fieldName, arrayAssociation: selected.arrayAssociation, component: selected.component,
      time: { mode: 'output_timestep', timestep: selected.outputTimestep }, region: { scope: 'whole_domain' },
      expectedContentVersion: selected.contentVersion, expectedPhysicalTime: selected.physicalTime,
    }, { signal: controller.signal, timeoutMs: 30_000 }).then(context => {
      if (controller.signal.aborted || getAuthSessionEpoch() !== epoch) return;
      const bound = context.readOnly === true && context.sessionId === sessionId && context.resultId === selected.resultId
        && context.fieldName === selected.fieldName && context.contentVersion === selected.contentVersion
        && context.outputTimestep === selected.outputTimestep && context.physicalTime === selected.physicalTime
        && context.arrayAssociation === selected.arrayAssociation && context.component === selected.component;
      setResolved({ key, unit: bound && ['m', 'mm', 'um', 'nm'].includes(context.coordinateUnit ?? '') ? context.coordinateUnit : null });
    }).catch(() => { if (!controller.signal.aborted) setResolved({ key, unit: null }); });
    return () => controller.abort();
  }, [key, sessionId, epoch, resolved?.key]);
  return key && resolved?.key === key ? resolved.unit : null;
}
