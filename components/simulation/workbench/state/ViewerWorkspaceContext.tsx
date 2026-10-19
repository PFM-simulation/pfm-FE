'use client';

import { createContext, useContext } from 'react';
import type { ResultRenderedFrame } from '@/lib/api/resultAnalysis';
import type { ViewerWorkspaceSelection } from '@/lib/api/workbenchState';
import type { AnalysisInstance } from '../../viewer/analysis/analysisTypes';

export interface ViewerWorkspaceController {
  saving: boolean;
  ready: boolean;
  message: string | null;
  restored: { key: string; selection: ViewerWorkspaceSelection } | null;
  save: (jobId: string, frame: ResultRenderedFrame, tools: AnalysisInstance[], region: ViewerWorkspaceSelection['indexRegion']) => Promise<void>;
}
export const ViewerWorkspaceContext = createContext<ViewerWorkspaceController | null>(null);
export function useViewerWorkspaceContext(): ViewerWorkspaceController | null { return useContext(ViewerWorkspaceContext); }
