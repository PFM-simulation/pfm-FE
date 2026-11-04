import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { LanguageProvider } from '@/components/providers/LanguageProvider';
import { ChatPanel } from '@/components/pages/simulation/simulation2/ChatPanel';
import type { ChatMessage } from '@/components/pages/simulation/simulation2/workflowTypes';

/** Real chat layout, scrolling, image hook/cache and HTTP adapter; only image HTTP is supplied by the browser test. */
function Surface() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  return <main className="flex h-dvh flex-col bg-background">
    <button onClick={() => setMessages([{ role: 'assistant', timestamp: new Date(),
      content: Array.from({ length: 18 }, (_, i) => `Result context ${i + 1}: preserve the original calculation.`).join('\n\n'),
      images: [{ assetId: 'ed92d8b0-8bed-4718-95fd-50c1a5012e1f',
        contentUrl: '/api/v1/chat-images/ed92d8b0-8bed-4718-95fd-50c1a5012e1f/content',
        mimeType: 'image/png', byteSize: 68, width: 1000, height: 430, altText: 'Lifecycle test graph' }],
    }])}>Insert graph answer</button>
    <ChatPanel className="min-h-0 flex-1" isActive messages={messages} isWorkflowActive
      displayNickname="Researcher" examplePrompts={[]} isMessagePending={false}
      isSendBlocked={false} isAwaitingAssistantResponse={false} chatSessionId="image-lifecycle-test"
      input="" onInputChange={() => undefined} currentSession={null} isBackendActionPending={false}
      onDeleteSessionStarted={() => undefined} onDeleteSessionFailed={() => undefined}
      onDeletedSession={() => undefined} onRenamedSession={() => undefined}
      onSendMessage={() => undefined} onRestoreFailedMessage={() => undefined} canRateAssistantMessages={false} />
  </main>;
}

createRoot(document.getElementById('root')!).render(<LanguageProvider><Surface /></LanguageProvider>);
