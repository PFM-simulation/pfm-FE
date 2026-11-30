import { act, cleanup, render, renderHook, screen, within } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { ChatPanel } from '@/components/pages/simulation/simulation2/ChatPanel';
import { mapApiChatMessages, mergeRefreshedChatMessages, reconcilePostedChatMessages } from '@/components/pages/simulation/simulation2/chatMessageState';
import { useChatMessageOperations } from '@/components/pages/simulation/simulation2/useChatMessageOperations';
import { getChatSessionMessages, type ChatMessage as ApiChatMessage } from '@/lib/api/chatSessions';
import { parseChatSessionEvent } from '@/lib/api/resourceEvents';
import * as apiClient from '@/lib/apiClient';

const message = (status: ApiChatMessage['status']): ApiChatMessage => ({
  messageId: 'persisted-user', role: 'user', content: '선택한 자료로 입력 초안을 만들어줘.',
  status, createdAt: new Date().toISOString(), images: [], simulationDraft: null,
});

const scrollToDescriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollTo');
beforeAll(() => Object.defineProperty(HTMLElement.prototype, 'scrollTo', { configurable: true, value: () => undefined }));
afterAll(() => {
  if (scrollToDescriptor) Object.defineProperty(HTMLElement.prototype, 'scrollTo', scrollToDescriptor);
  else Reflect.deleteProperty(HTMLElement.prototype, 'scrollTo');
});

function panelProps(status: ApiChatMessage['status']) {
  return {
    className: 'h-screen', isActive: true, messages: mapApiChatMessages([message(status)]),
    isWorkflowActive: false, displayNickname: 'Researcher', examplePrompts: [],
    isMessagePending: status === 'pending', isSendBlocked: false, isAwaitingAssistantResponse: status === 'pending',
    chatSessionId: 'session', input: '다음 요청', onInputChange: vi.fn(), currentSession: null,
    isBackendActionPending: false, onDeleteSessionStarted: vi.fn(), onDeleteSessionFailed: vi.fn(),
    onDeletedSession: vi.fn(), onRenamedSession: vi.fn(), onSendMessage: vi.fn(),
    onRestoreFailedMessage: vi.fn(), canRateAssistantMessages: false,
  };
}

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('persisted response-processing failure', () => {
  it('shows the processing failure of a delivered message instead of only a sent checkmark', () => {
    const props = panelProps('failed');
    render(<ChatPanel {...props} />);
    const log = screen.getByRole('log');
    expect(within(log).getByText('답변 처리 실패')).toBeTruthy();
    expect(within(log).getByRole('alert').textContent).toBe('메시지는 전송되었지만 챗봇이 답변을 생성하지 못했습니다.');
    expect(within(log).queryByText('전송됨')).toBeNull();
    expect(within(log).queryByText('메시지 전달 여부를 확인할 수 없습니다.')).toBeNull();
    expect(within(log).queryByRole('button')).toBeNull();
    expect(props.onSendMessage).not.toHaveBeenCalled();
    expect(props.onRestoreFailedMessage).not.toHaveBeenCalled();
    expect((screen.getByRole('button', { name: '메시지 전송' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it.each(['pending', 'completed'] as const)('keeps %s delivery distinct from processing failure', status => {
    render(<ChatPanel {...panelProps(status)} />);
    const log = screen.getByRole('log');
    expect(within(log).getByText('전송됨')).toBeTruthy();
    expect(within(log).queryByText('답변 처리 실패')).toBeNull();
    expect((screen.getByRole('button', { name: '메시지 전송' }) as HTMLButtonElement).disabled).toBe(status === 'pending');
  });

  it('updates one accepted row from pending to failure and clears the notice after an authoritative completion', () => {
    const view = render(<ChatPanel {...panelProps('pending')} />);
    view.rerender(<ChatPanel {...panelProps('failed')} />);
    expect(screen.getByRole('log').querySelectorAll('[data-chat-role="user"]')).toHaveLength(1);
    expect(within(screen.getByRole('log')).getByRole('alert')).toBeTruthy();
    view.rerender(<ChatPanel {...panelProps('completed')} />);
    expect(within(screen.getByRole('log')).queryByRole('alert')).toBeNull();
    expect(within(screen.getByRole('log')).getByText('전송됨')).toBeTruthy();
  });

  it('preserves failed status across REST and WebSocket, without calling transport delivery a failure', async () => {
    const failed = message('failed');
    vi.spyOn(apiClient, 'apiRequest').mockResolvedValue({ items: [failed] });
    const history = await getChatSessionMessages('session');
    const event = parseChatSessionEvent({ type: 'updated', channel: 'messages', resourceId: 'session',
      sequence: 2, occurredAt: failed.createdAt, data: { items: [failed] } }, 'session');
    expect(event.type).toBe('updated');
    if (event.type !== 'updated') throw new Error('Expected authoritative update');
    for (const items of [history.items, event.data.items]) {
      expect(mapApiChatMessages(items)[0]).toMatchObject({ id: failed.messageId, deliveryStatus: 'sent', processingStatus: 'failed' });
    }
  });

  it('reconciles accepted pending to failed as one message and releases only the completed operation', () => {
    const { result } = renderHook(() => useChatMessageOperations());
    const pending = message('pending');
    act(() => result.current.setOperationForSession('session', {
      clientMessageId: 'local', content: pending.content, createdAt: new Date(), knownServerMessageIds: new Set(), phase: 'sending',
    }));
    act(() => { result.current.reconcileSessionMessages('session', [pending]); });
    expect(result.current.pendingSessionIds.has('session')).toBe(true);
    expect(result.current.serverPendingSessionIds.has('session')).toBe(true);
    let terminal = mapApiChatMessages([pending]);
    act(() => { terminal = result.current.reconcileSessionMessages('session', [{ ...pending, status: 'failed' }]); });
    expect(result.current.pendingSessionIds.has('session')).toBe(false);
    expect(result.current.serverPendingSessionIds.has('session')).toBe(false);
    expect(result.current.getOperationForSession('session')).toBeUndefined();
    const posted = reconcilePostedChatMessages([], 'local', pending, null);
    const merged = mergeRefreshedChatMessages(posted, terminal);
    expect(merged).toHaveLength(1);
    expect(merged[0]).toMatchObject({ id: pending.messageId, deliveryStatus: 'sent', processingStatus: 'failed' });
  });
});
