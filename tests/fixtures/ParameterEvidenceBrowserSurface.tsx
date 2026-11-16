import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { LanguageProvider } from '@/components/providers/LanguageProvider';
import { ChatPanel } from '@/components/pages/simulation/simulation2/ChatPanel';
import { mapApiChatMessages } from '@/components/pages/simulation/simulation2/chatMessageState';
import type { ChatMessage } from '@/components/pages/simulation/simulation2/workflowTypes';
import { sendChatSessionMessage } from '@/lib/api/chatSessions';
import { useReviewedReferenceSelection, ReviewedReferenceContext } from '@/components/simulation/evidence/useReviewedReferenceSelection';
import { useParameterEvidence, ParameterEvidenceContext } from '@/components/simulation/evidence/useParameterEvidence';
import { ParameterEvidenceDesktopHost, ParameterEvidenceMobileHost } from '@/components/simulation/evidence/ParameterEvidencePanel';

/** Actual chat, source picker, hooks, HTTP adapters and evidence hosts; HTTP alone is mocked by Playwright. */
function Surface() {
  const mobile = window.innerWidth < 768;
  const selection = useReviewedReferenceSelection('session', true);
  const evidence = useParameterEvidence('session', () => undefined);
  const [input, setInput] = useState('');
  const [pending, setPending] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([{ role: 'assistant', content: 'Select a reviewed reference to prepare its input.', timestamp: new Date() }]);
  const send = async () => {
    if (pending || !input.trim()) return;
    const sent = selection.selection;
    const researchSent = selection.research.selection;
    setPending(true);
    try {
      const response = await sendChatSessionMessage('session', { content: input, ...(sent ? { referenceSelection: sent } : {}), ...(researchSent ? { researchSelection: researchSent } : {}) });
      selection.accepted(sent);
      selection.research.accepted(researchSent);
      setMessages(previous => [...previous, ...mapApiChatMessages([response.userMessage, ...(response.assistantMessage ? [response.assistantMessage] : [])])]);
      setInput('');
    } finally { setPending(false); }
  };
  return <ReviewedReferenceContext.Provider value={selection}><ParameterEvidenceContext.Provider value={evidence}>
    <main className="flex h-dvh min-w-0 bg-background">
      <div className="h-full min-w-0 flex-1">
        <ChatPanel className="h-full" isActive messages={messages} isWorkflowActive displayNickname="Researcher" examplePrompts={[]}
          isMessagePending={pending} isSendBlocked={false} isAwaitingAssistantResponse={false} chatSessionId="session"
          input={input} onInputChange={setInput} currentSession={null} isBackendActionPending={pending}
          onDeleteSessionStarted={() => undefined} onDeleteSessionFailed={() => undefined} onDeletedSession={() => undefined}
          onRenamedSession={() => undefined} onSendMessage={send} onRestoreFailedMessage={() => undefined} canRateAssistantMessages={false} />
      </div>
      {!mobile && <aside className="h-full w-[450px] min-w-0 border-l"><ParameterEvidenceDesktopHost mobile={false}><input aria-label="Unsaved editor" defaultValue="unsaved" /></ParameterEvidenceDesktopHost></aside>}
      <ParameterEvidenceMobileHost mobile={mobile} />
    </main>
  </ParameterEvidenceContext.Provider></ReviewedReferenceContext.Provider>;
}
createRoot(document.getElementById('root')!).render(<LanguageProvider><Surface /></LanguageProvider>);
