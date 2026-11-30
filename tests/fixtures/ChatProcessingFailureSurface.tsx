import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { LanguageProvider, useLanguage } from '@/components/providers/LanguageProvider';
import { ChatPanel } from '@/components/pages/simulation/simulation2/ChatPanel';
import { mapApiChatMessages } from '@/components/pages/simulation/simulation2/chatMessageState';
import type { ChatMessageProcessingStatus } from '@/lib/api/chatSessions';

/** Actual chat layout and translations; source rows and callbacks are synthetic, without network writes. */
function Surface() {
  const [status, setStatus] = useState<ChatMessageProcessingStatus>('failed');
  const [sends, setSends] = useState(0);
  const { setLanguage } = useLanguage();
  return <main className="mx-auto flex h-dvh max-w-3xl flex-col bg-background">
    <div className="flex flex-wrap gap-2 p-2">
      <button onClick={() => setLanguage('en')}>English</button>
      <button onClick={() => setStatus('pending')}>Pending fixture</button>
      <button onClick={() => setStatus('completed')}>Completed fixture</button>
      <button onClick={() => setStatus('failed')}>Failed fixture</button>
      <output data-testid="send-count">{sends}</output>
    </div>
    <ChatPanel className="min-h-0 flex-1" isActive
      messages={mapApiChatMessages([{ messageId: 'persisted', role: 'user', status, createdAt: new Date().toISOString(), content: 'Al–Fe 입력 초안을 만들어줘.', images: [] }])}
      isWorkflowActive={false} displayNickname="Researcher" examplePrompts={[]} isMessagePending={status === 'pending'}
      isSendBlocked={false} isAwaitingAssistantResponse={status === 'pending'} chatSessionId="fixture-session"
      input="Follow-up request" onInputChange={() => undefined} currentSession={null} isBackendActionPending={false}
      onDeleteSessionStarted={() => undefined} onDeleteSessionFailed={() => undefined}
      onDeletedSession={() => undefined} onRenamedSession={() => undefined}
      onSendMessage={() => setSends(value => value + 1)} onRestoreFailedMessage={() => undefined} canRateAssistantMessages={false} />
  </main>;
}
createRoot(document.getElementById('root')!).render(<LanguageProvider><Surface /></LanguageProvider>);
