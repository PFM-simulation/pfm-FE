import { apiRequest } from '../apiClient';
import type { ComparisonFrame, ResultComparison, ResultComparisonRequest } from './resultComparison';

export type WorkspaceStatus = 'empty' | 'current' | 'stale' | 'unavailable';
/** Wire DTO: independent of viewer components and their in-memory results. */
export interface SavedAnalysisTool {
  id: string;
  type: 'colorMap' | 'range' | 'profile' | 'stats' | 'time' | 'export' | 'probe' | 'slice' | 'threshold'
    | 'contour' | 'histogram' | 'statistics' | 'integrate' | 'calculator' | 'gradient' | 'connectivity' | 'timePlot';
  field: string;
  enabled: boolean;
  visible: boolean;
  collapsed: boolean;
  sourceInstanceId: string | null;
  config: {
    min: number; max: number; bins: number; axis: 0 | 1 | 2; position: number;
    isoValues: string; expression: string; outputName: string; coordinate: [number, number, number] | null;
    component: 'magnitude' | 'x' | 'y' | 'z'; metric: 'mean' | 'min' | 'max'; regionId: number;
  };
}
export interface ViewerWorkspaceSelection {
  sessionId: string;
  simulationId: string;
  jobId: string;
  frame: ComparisonFrame & { expectedContentVersion: string; expectedPhysicalTime: number | null };
  tools: SavedAnalysisTool[];
  indexRegion: [number, number, number, number, number, number] | null;
}
export interface ViewerWorkspace {
  schemaVersion: 'pfm.viewer_workspace.v1';
  revision: number;
  updatedAt: string | null;
  status: WorkspaceStatus;
  selection: ViewerWorkspaceSelection | null;
  message: string | null;
}
export interface ComparisonWorkspace {
  schemaVersion: 'pfm.comparison_workspace.v1';
  revision: number;
  updatedAt: string | null;
  status: WorkspaceStatus;
  selection: ResultComparisonRequest | null;
  result: ResultComparison | null;
  beforeSimulationId: string | null;
  afterSimulationId: string | null;
  message: string | null;
}

/** Account identity comes exclusively from the authenticated API request. */
export function getViewerWorkspace(signal?: AbortSignal, timeoutMs = 60_000): Promise<ViewerWorkspace> {
  return apiRequest('/api/v1/workbench-states/viewer', { signal, timeoutMs });
}
export function saveViewerWorkspace(expectedRevision: number, selection: ViewerWorkspaceSelection, signal?: AbortSignal): Promise<ViewerWorkspace> {
  return apiRequest('/api/v1/workbench-states/viewer', { method: 'PUT', body: JSON.stringify({ expectedRevision, selection }), signal, timeoutMs: 60_000 });
}
export function getComparisonWorkspace(signal?: AbortSignal): Promise<ComparisonWorkspace> {
  return apiRequest('/api/v1/workbench-states/comparison', { signal, timeoutMs: 60_000 });
}
/** Computes once on the server and stores only its own validated report. */
export function saveComparisonWorkspace(expectedRevision: number, selection: ResultComparisonRequest, signal?: AbortSignal): Promise<ComparisonWorkspace> {
  return apiRequest('/api/v1/workbench-states/comparison', { method: 'PUT', body: JSON.stringify({ expectedRevision, selection }), signal, timeoutMs: 240_000 });
}
