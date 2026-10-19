'use client';

import { useEffect, useRef } from 'react';
import type { AnalysisEvidenceSource } from '@/lib/api/analysisEvidence';

/** initialTimestep applies only on mount; an already mounted viewer needs one explicit selection. */
export function useEvidenceFrameSelection(source: AnalysisEvidenceSource | null | undefined, resultId: string, fieldName: string,
  timesteps: number[], select: (timestep: number) => void) {
  const applied = useRef<AnalysisEvidenceSource | null>(null);
  useEffect(() => {
    if (!source || applied.current === source || source.resultId !== resultId || source.fieldName !== fieldName
      || !timesteps.includes(source.outputTimestep)) return;
    applied.current = source;
    select(source.outputTimestep);
  }, [source, resultId, fieldName, timesteps, select]);
}
