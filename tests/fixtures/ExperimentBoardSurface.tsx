import { createRoot } from 'react-dom/client';
import { ExperimentBoardPage } from '@/components/pages/experiment-board/ExperimentBoardPage';
import { ExperimentSaveAction } from '@/components/simulation/viewer/ExperimentSaveAction';

const frame = { resultId: '11111111-1111-4111-8111-111111111111', fieldName: 'SI', outputTimestep: 17,
  arrayAssociation: 'point' as const, component: 0, contentVersion: 'a'.repeat(64), physicalTime: 0.001, sourceKind: 'original' as const };
const selection = { sessionId: '22222222-2222-4222-8222-222222222222', simulationId: '33333333-3333-4333-8333-333333333333',
  jobId: '44444444-4444-4444-8444-444444444444', frame: { ...frame, expectedContentVersion: frame.contentVersion, expectedPhysicalTime: frame.physicalTime }, tools: [], indexRegion: null };

/** 실제 저장소 호출 없이 제품 UI와 전송 어댑터를 실행하는 브라우저 검증 표면이다. */
function Surface() {
  return <><div className="p-4"><input aria-label="작성 중인 시뮬레이션 메모" className="w-full border p-2" /><ExperimentSaveAction disabled={false} selection={() => selection} capture={async () => {
    const canvas = document.createElement('canvas'); canvas.width = 900; canvas.height = 500;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#e2e8f0'; context.fillRect(0, 0, 900, 500);
    context.fillStyle = '#334155'; context.font = '28px sans-serif'; context.fillText('UI verification fixture', 40, 70);
    return { workspace: { jobId: selection.jobId, frame, tools: [], indexRegion: null }, png: canvas.toDataURL('image/png'), presentation: { renderMode: 'surface', colorMapId: 'viridis' } };
  }} /></div><ExperimentBoardPage /></>;
}
createRoot(document.getElementById('root')!).render(<Surface />);
