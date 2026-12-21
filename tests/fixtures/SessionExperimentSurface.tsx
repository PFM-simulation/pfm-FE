import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ChatSessionEntryGate } from '@/components/simulation/sessions/ChatSessionEntryGate';
import { ExperimentBoardDialog } from '@/components/pages/experiment-board/ExperimentBoardDialog';
import { Toaster } from '@/components/ui/toaster';

const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
function Surface() {
  const [boardOpen, setBoardOpen] = useState(false);
  const [generation, setGeneration] = useState(0);
  return <QueryClientProvider client={client}>
    <nav className="relative z-10 flex gap-2 p-2">
      <button className="min-h-11" onClick={() => setBoardOpen(true)}>실험 게시판 열기</button>
      <button className="min-h-11" onClick={() => setGeneration(value => value + 1)}>세션 진입 화면</button>
    </nav>
    <ChatSessionEntryGate key={generation} />
    <ExperimentBoardDialog user={{ userId: 'member', role: 'user' }} open={boardOpen} onOpenChange={setBoardOpen} />
    <Toaster />
  </QueryClientProvider>;
}
createRoot(document.getElementById('root')!).render(<Surface />);
