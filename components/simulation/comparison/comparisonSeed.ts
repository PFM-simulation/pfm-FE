import type { ResultRenderedFrame } from '@/lib/api/resultAnalysis';
import type { ComparisonFrame } from '@/lib/api/resultComparison';

export interface ComparisonSeed {
  simulationId: string;
  resultId: string;
  fieldName?: string | null;
  outputTimestep?: number | null;
  arrayAssociation?: 'point' | 'cell';
  component?: ComparisonFrame['component'];
  expectedContentVersion?: string;
  expectedPhysicalTime?: number | null;
}

/** Pin only an exact completed render. Pending controls retain the explicit manual selection flow. */
export function comparisonSeedFromRenderedFrame(seed: ComparisonSeed | undefined, frame: ResultRenderedFrame | null): ComparisonSeed | undefined {
  if (!seed || !frame || seed.resultId !== frame.resultId || seed.fieldName !== frame.fieldName
    || seed.outputTimestep !== frame.outputTimestep || !/^[0-9a-f]{64}$/.test(frame.contentVersion)) return seed;
  return { ...seed, arrayAssociation: frame.arrayAssociation, component: frame.component,
    expectedContentVersion: frame.contentVersion, expectedPhysicalTime: frame.physicalTime };
}
