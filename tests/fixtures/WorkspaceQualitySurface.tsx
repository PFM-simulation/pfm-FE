import { createRoot } from 'react-dom/client';
import { useState } from 'react';
import { useCompositionFields } from '@/components/pages/simulation/simulation2/useCompositionFields';
import { CustomFieldSelector } from '@/components/simulation/viewer/CustomFieldSelector';
import { useViewerWorkspace } from '@/components/simulation/workbench/state/useViewerWorkspace';
import { ViewerWorkspaceRestoreAction } from '@/components/simulation/workbench/state/ViewerWorkspaceRestoreAction';
import { RunQualitySessionDialog } from '@/components/simulation/archive/RunQualitySessionDialog';
import { DEFAULT_UI_PREFERENCES } from '@/components/simulation/workbench/preferences/uiPreferences';
import { createUITokens } from '@/components/simulation/workbench/preferences/uiScale';

// 격리된 로컬 HTTP fixture용 토큰이며 운영 계정과 관계없다.
sessionStorage.setItem('access_token', 'workspace-quality-browser-fixture');
const frame = { resultId: 'result', fieldName: 'SI', outputTimestep: 10, contentVersion: 'a'.repeat(64), physicalTime: null, sourceKind: 'original' as const, arrayAssociation: 'point' as const, component: 'scalar' as const };
document.documentElement.dataset.uiPreferences = 'true';
Object.entries(createUITokens(DEFAULT_UI_PREFERENCES, { width: innerWidth, height: innerHeight,
  availableWidth: innerWidth, availableHeight: innerHeight, devicePixelRatio, coarsePointer: matchMedia('(pointer: coarse)').matches,
})).forEach(([key, value]) => document.documentElement.style.setProperty(key, value));

function Surface() {
  const [opened, setOpened] = useState('');
  const ordered = useCompositionFields(['MG', 'SI', 'RP2'], 'job');
  const model = useViewerWorkspace({ sessionTitle: '실험 세션', sessionId: 'session', simulationId: 'simulation', ready: true,
    navigate: () => {}, open: async selection => { setOpened(`${selection.frame.fieldName}:${selection.frame.outputTimestep}`); } });
  return <main className="min-w-0 space-y-4 p-3">
    <h1>작업 저장·품질 평가 검증</h1>
    <div className="flex flex-wrap gap-2">
      <button className="rounded border p-3" disabled={!model.controller.ready || model.controller.saving}
        onClick={() => void model.controller.save('job', frame, [], null)}>작업 저장</button>
      <ViewerWorkspaceRestoreAction loading={model.loading || model.controller.saving} snapshots={model.controller.snapshots} />
      <RunQualitySessionDialog sessionId="session" simulationId="simulation" resultId="result" />
    </div>
    <div data-test-fields><CustomFieldSelector selectedField="MG" fieldsAvailable={ordered} mobileDialog onFieldChange={() => {}} /></div>
    <p role="status">{model.controller.message}</p><output aria-label="복원한 원본">{opened}</output>
  </main>;
}
createRoot(document.getElementById('root')!).render(<Surface />);
