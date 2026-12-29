import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ExperimentBoardDialog } from '@/components/pages/experiment-board/ExperimentBoardDialog';

const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
/** 실제 게시판 UI·전송 어댑터를 사용하는 로컬 브라우저 검증 화면이다. */
function Surface() {
  const [open, setOpen] = useState(false);
  const role = location.search === '?manager' ? 'kmu_cmsl' : 'user';
  return <QueryClientProvider client={client}><main className="p-4">
    <input aria-label="작성 중인 시뮬레이션 메모" className="w-full border p-2" />
    <button className="min-h-11 p-2" onClick={() => setOpen(true)}>실험 게시판 열기</button>
    <ExperimentBoardDialog user={{ userId: 'member', role }} open={open} onOpenChange={setOpen} />
  </main></QueryClientProvider>;
}
createRoot(document.getElementById('root')!).render(<Surface />);
