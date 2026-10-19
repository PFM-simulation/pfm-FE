import { afterEach, expect, it, vi } from 'vitest';
import { apiRequest } from '@/lib/apiClient';
import { getChatSessionMessages } from '@/lib/api/chatSessions';
import { getAnalysisEvidence } from '@/lib/api/analysisEvidence';
import { parseChatSessionEvent } from '@/lib/api/resourceEvents';
import { mapApiChatMessages, mergeRefreshedChatMessages } from '@/components/pages/simulation/simulation2/chatMessageState';
vi.mock('@/lib/apiClient', () => ({ apiRequest: vi.fn() }));
afterEach(() => vi.resetAllMocks());
const message = { messageId: 'm', role: 'assistant', content: 'mean 0.1', status: 'completed', createdAt: '2026-10-19T10:00:00Z' };
it.each(['recorded', 'legacy'])('preserves %s receipt across HTTP load and realtime snapshot/update replacement', async status => {
  const item = { ...message, analysisEvidence: { status } };
  vi.mocked(apiRequest).mockResolvedValue({ items: [item] });
  const initial = mapApiChatMessages((await getChatSessionMessages('session')).items);
  expect(initial[0].analysisEvidence).toEqual({ status });
  for (const type of ['snapshot', 'updated']) {
    const event = parseChatSessionEvent({ type, channel: 'messages', resourceId: 'session', sequence: 1, occurredAt: message.createdAt, data: { items: [item] } }, 'session');
    if (event.type !== 'snapshot' && event.type !== 'updated') throw Error('Expected message event');
    expect(mergeRefreshedChatMessages(initial, mapApiChatMessages(event.data.items))[0].analysisEvidence).toEqual({ status });
  }
});
it.each([{ role: 'user' }, { status: 'pending' }, { analysisEvidence: { status: 'invented' } }, { analysisEvidence: null }])('keeps original messages without trusting an invalid receipt %j', async patch => {
  const item = { ...message, analysisEvidence: { status: 'recorded' }, ...patch };
  vi.mocked(apiRequest).mockResolvedValue({ items: [item] });
  expect((await getChatSessionMessages('session')).items[0].analysisEvidence).toBeUndefined();
  const event = parseChatSessionEvent({ type: 'snapshot', channel: 'messages', resourceId: 'session', sequence: 1, occurredAt: message.createdAt, data: { items: [item] } }, 'session');
  expect(event.type === 'snapshot' && event.data.items[0].analysisEvidence).toBeUndefined();
});
it('uses encoded resource IDs and a cancellable GET with no mutation body', async () => {
  const response = { schemaVersion: 'pfm.analysis_evidence.v1', readOnly: true, messageId: 'm/x', status: 'legacy', message: '새 분석으로 확인', evidenceId: null, recordedAt: null, sources: [] };
  vi.mocked(apiRequest).mockResolvedValue(response); const controller = new AbortController();
  expect(await getAnalysisEvidence('s/x', 'm/x', controller.signal)).toEqual(response);
  expect(apiRequest).toHaveBeenCalledWith('/api/v1/chat-sessions/s%2Fx/messages/m%2Fx/evidence', { signal: controller.signal, timeoutMs: 60000 });
});
it.each([{ status: 'current' }, { messageId: 'other' }, { readOnly: false }, { status: 'unavailable', sources: [{}] }])('rejects a mismatched evidence envelope %j', async patch => {
  vi.mocked(apiRequest).mockResolvedValue({ schemaVersion: 'pfm.analysis_evidence.v1', readOnly: true, messageId: 'm', status: 'legacy', sources: [], ...patch });
  await expect(getAnalysisEvidence('s', 'm')).rejects.toThrow('근거 응답');
});
