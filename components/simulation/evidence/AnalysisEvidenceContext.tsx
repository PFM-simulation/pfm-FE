'use client';

import { createContext, useContext } from 'react';
import type { useAnalysisEvidence } from './useAnalysisEvidence';

export const AnalysisEvidenceContext = createContext<ReturnType<typeof useAnalysisEvidence> | null>(null);
export function useAnalysisEvidenceContext() { return useContext(AnalysisEvidenceContext); }
