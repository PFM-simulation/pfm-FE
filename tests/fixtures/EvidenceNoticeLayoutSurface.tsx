import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { VisualizationWorkbenchView } from '@/components/simulation/workbench/VisualizationWorkbenchView';
import { EvidenceFrameNotice } from '@/components/simulation/evidence/EvidenceFrameNotice';
import { AnalysisEvidenceContext } from '@/components/simulation/evidence/AnalysisEvidenceContext';
import { useAnalysisEvidence } from '@/components/simulation/evidence/useAnalysisEvidence';
import { VtkViewerToolbar } from '@/components/simulation/viewer/VtkViewerToolbar';
import { WorkbenchSettingsContext, useWorkbenchSettingsState } from '@/components/simulation/workbench/useWorkbenchSettings';
import { Button } from '@/components/ui/button';
import type { AnalysisEvidenceSource } from '@/lib/api/analysisEvidence';
import type { ResultRenderedFrame } from '@/lib/api/resultAnalysis';

const source = { resultId: 'original-result', fieldName: 'pfrac_LIQUID:L', outputTimestep: 10,
  contentVersion: 'a'.repeat(64), physicalTime: 0.1, arrayAssociation: 'point', component: 0, scope: 'whole_domain' } as AnalysisEvidenceSource;
const frame: ResultRenderedFrame = { resultId: 'next-result', fieldName: 'FE', outputTimestep: 0,
  contentVersion: 'b'.repeat(64), physicalTime: 0.02, arrayAssociation: 'point', component: 0, sourceKind: 'original' };
const idle = { phase: 'idle' as const, resultId: null, startedAt: null, lastCheckedAt: null, lastError: null };

/** Actual Workbench/notice/toolbar/CSS, with local callback state and no server or VTK data access. */
function EvidenceNoticeLayoutSurface() {
  const settings = useWorkbenchSettingsState();
  const [notice, setNotice] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const [fullscreenClicks, setFullscreenClicks] = useState(0);
  const [toolbarClicks, setToolbarClicks] = useState(0);
  const [uiVisible, setUiVisible] = useState(true);
  const evidence = { navigationTarget: notice ? source : null, clearNavigation: () => setNotice(false) } as ReturnType<typeof useAnalysisEvidence>;
  return <WorkbenchSettingsContext.Provider value={settings}><AnalysisEvidenceContext.Provider value={evidence}>
    <main style={{ height: '100dvh', width: new URLSearchParams(location.search).has('narrow') ? 'min(100%, 640px)' : '100%' }}>
      <div className="flex h-12 gap-3 p-2"><button onClick={() => setNotice(true)}>안내 다시 표시</button><button onClick={() => setUiVisible(value => !value)}>보기 UI 전환</button><output data-testid="fullscreen-clicks">{fullscreenClicks}</output><output data-testid="toolbar-clicks">{toolbarClicks}</output></div>
      <div style={{ height: 'calc(100% - 48px)' }}>
        <VisualizationWorkbenchView showVisualization isViewerUiVisible={uiVisible} isFullscreen={fullscreen}
          preparationState={idle} onStatusPortalElementChange={() => undefined}
          onToggleFullscreen={async () => { setFullscreen(value => !value); setFullscreenClicks(value => value + 1); }}>
          <div className="flex h-full min-h-0 flex-col bg-background" data-testid="preserved-viewer">
            <EvidenceFrameNotice frame={frame} />
            {uiVisible && <VtkViewerToolbar ariaLabel="뷰어 도구" showAdvancedLabel="추가 도구" hideAdvancedLabel="추가 도구 닫기">{() => <div data-vtk-toolbar-row="controls" className="flex w-full gap-2"><Button onClick={() => setToolbarClicks(value => value + 1)}>재생</Button><Button className="ml-auto" onClick={() => setToolbarClicks(value => value + 1)}>맞춤</Button></div>}</VtkViewerToolbar>}
            <div className="min-h-0 flex-1 bg-slate-100">시각화 영역</div>
          </div>
        </VisualizationWorkbenchView>
      </div>
    </main>
  </AnalysisEvidenceContext.Provider></WorkbenchSettingsContext.Provider>;
}
createRoot(document.getElementById('root')!).render(<EvidenceNoticeLayoutSurface />);
