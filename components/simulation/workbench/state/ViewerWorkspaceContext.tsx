'use client';

import { createContext, useContext } from 'react';
import type { ResultRenderedFrame } from '@/lib/api/resultAnalysis';
import type { ViewerCameraState, ViewerWorkspaceSelection, WorkspaceStatus } from '@/lib/api/workbenchState';
import type { AnalysisInstance } from '../../viewer/analysis/analysisTypes';
import type { ViewerSnapshotsController } from './useViewerSnapshots';

export interface ViewerWorkspaceCapture {
  jobId: string;
  frame: ResultRenderedFrame;
  tools: AnalysisInstance[];
  indexRegion: ViewerWorkspaceSelection['indexRegion'];
  camera?: ViewerCameraState | null;
}

export interface ViewerWorkspaceController {
  loading: boolean;
  workspaceStatus: WorkspaceStatus | null;
  restore: () => Promise<void>;
  saving: boolean;
  ready: boolean;
  message: string | null;
  restored: { key: string; selection: ViewerWorkspaceSelection } | null;
  save: (jobId: string, frame: ResultRenderedFrame, tools: AnalysisInstance[], region: ViewerWorkspaceSelection['indexRegion'], camera?: ViewerCameraState | null) => Promise<void>;
  snapshots?: ViewerSnapshotsController;
  captureSelection?: (capture: ViewerWorkspaceCapture) => ViewerWorkspaceSelection | null;
  canCapture?: boolean;
}
export const ViewerWorkspaceContext = createContext<ViewerWorkspaceController | null>(null);
export function useViewerWorkspaceContext(): ViewerWorkspaceController | null { return useContext(ViewerWorkspaceContext); }
