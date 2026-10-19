import type { ResultRenderedFrame } from '@/lib/api/resultAnalysis';
import type { ViewerWorkspaceSelection } from '@/lib/api/workbenchState';
import type { AnalysisInstance } from '../../viewer/analysis/analysisTypes';

/** The completed render must still match the server-verified saved source. */
export function matchesSavedViewerFrame(frame: ResultRenderedFrame | null, saved: ViewerWorkspaceSelection): boolean {
  const expected = saved.frame;
  return !!frame && frame.resultId === expected.resultId && frame.fieldName === expected.fieldName
    && frame.outputTimestep === expected.outputTimestep && frame.contentVersion === expected.expectedContentVersion
    && frame.physicalTime === expected.expectedPhysicalTime && frame.arrayAssociation === expected.arrayAssociation
    && frame.component === expected.component;
}
export function restoreAnalysisTools(saved: ViewerWorkspaceSelection): AnalysisInstance[] {
  return saved.tools.map(({ sourceInstanceId, ...tool }) => ({ ...tool,
    source: sourceInstanceId === null ? { kind: 'original' } : { kind: 'analysis', instanceId: sourceInstanceId } }));
}
