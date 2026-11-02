import { afterEach, expect, it, vi } from 'vitest';
import { apiRequest } from '@/lib/apiClient';
import { getParameterEvidence, parseParameterEvidence } from '@/lib/api/parameterEvidence';
import { getChatSessionMessages, sendChatSessionMessage } from '@/lib/api/chatSessions';
import { parseChatSessionEvent } from '@/lib/api/resourceEvents';
import { mapApiChatMessages } from '@/components/pages/simulation/simulation2/chatMessageState';
import { ALFE_REVIEWED_REFERENCE } from '@/components/simulation/evidence/reviewedReferences';
import fixture from './fixtures/parameterEvidence.json';

vi.mock('@/lib/apiClient', () => ({ apiRequest: vi.fn() }));
afterEach(() => vi.resetAllMocks());
const message = { messageId: 'message', role: 'assistant', status: 'completed', content: 'Prepared input.', createdAt: '2026-10-26T12:00:00Z' };

it('reads only owner-scoped metadata with cancellation, no cache, and preserves all 103 literal values', async () => {
  vi.mocked(apiRequest).mockResolvedValue({ ...fixture, messageId: 'm/x' });
  const abort = new AbortController();
  const data = await getParameterEvidence('s/x', 'm/x', abort.signal);
  expect(apiRequest).toHaveBeenCalledExactlyOnceWith('/api/v1/chat-sessions/s%2Fx/messages/m%2Fx/parameter-evidence', { signal: abort.signal, cache: 'no-store', timeoutMs: 60000 });
  expect(data.evidence?.parameters).toEqual(fixture.evidence.parameters);
  expect(data.evidence?.parameters).toHaveLength(103);
  expect(data.evidence?.parameters.find(row => row.inputName === 'WF2')).toMatchObject({ value: '0.016', sourceIds: ['paper:jfes-91-730'] });
  expect(data.evidence?.parameters.find(row => row.inputName === 'COOLRATE')?.sourceIds).toEqual(['reference:alfe-1p6-reference-v1']);
});

it.each(['message', 'url', 'credentials', 'duplicate', 'missingSource', 'hidden', 'schema', 'numericValue'] as const)('rejects invalid %s evidence before display', variant => {
  const data = structuredClone(fixture);
  if (variant === 'message') data.messageId = 'other';
  if (variant === 'url') data.evidence.sources[0].url = 'javascript:alert(1)';
  if (variant === 'credentials') data.evidence.sources[0].url = 'https://user:secret@example.org/paper';
  if (variant === 'duplicate') data.evidence.parameters.push(data.evidence.parameters[0]);
  if (variant === 'missingSource') data.evidence.parameters[0].sourceIds = ['missing'];
  if (variant === 'hidden') data.status = 'unavailable';
  if (variant === 'schema') data.evidence.schemaVersion = 2;
  if (variant === 'numericValue') Object.assign(data.evidence.parameters[0], { value: 2 });
  expect(() => parseParameterEvidence(data, 'message')).toThrow();
});

it.each(['legacy', 'unavailable'])('accepts source-free %s without manufacturing sources', status => {
  expect(parseParameterEvidence({ ...fixture, status, evidence: null, applicationStatus: null, evidenceId: null, recordedAt: null }, 'message').evidence).toBeNull();
});

it('preserves the optional completed-assistant receipt through HTTP, WS and view models', async () => {
  const item = { ...message, parameterEvidence: { status: 'recorded' } };
  vi.mocked(apiRequest).mockResolvedValue({ items: [item] });
  expect(mapApiChatMessages((await getChatSessionMessages('s')).items)[0].parameterEvidence).toEqual({ status: 'recorded' });
  for (const type of ['snapshot', 'updated']) {
    const event = parseChatSessionEvent({ type, channel: 'messages', resourceId: 's', sequence: 1, occurredAt: message.createdAt, data: { items: [item] } }, 's');
    if (event.type !== 'snapshot' && event.type !== 'updated') throw Error('Expected messages');
    expect(mapApiChatMessages(event.data.items)[0].parameterEvidence).toEqual({ status: 'recorded' });
  }
});

it.each([{ role: 'user' }, { status: 'pending' }, { parameterEvidence: { status: 'made-up' } }, { parameterEvidence: undefined }])('keeps ordinary text and omits ineligible receipt %j', async change => {
  vi.mocked(apiRequest).mockResolvedValue({ items: [{ ...message, parameterEvidence: { status: 'recorded' }, ...change }] });
  const data = (await getChatSessionMessages('s')).items[0];
  expect(data.content).toBe(message.content);
  expect(data.parameterEvidence).toBeUndefined();
});

it('sends an explicitly selected immutable reference and leaves ordinary requests unchanged', async () => {
  vi.mocked(apiRequest).mockResolvedValue({ userMessage: { ...message, role: 'user', status: 'pending' }, assistantMessage: null, simulationDraft: null });
  await sendChatSessionMessage('s', { content: 'Prepare the input.', referenceSelection: ALFE_REVIEWED_REFERENCE });
  expect(JSON.parse(vi.mocked(apiRequest).mock.calls[0][1]!.body as string)).toEqual({ content: 'Prepare the input.', referenceSelection: ALFE_REVIEWED_REFERENCE });
  await sendChatSessionMessage('s', { content: 'Plot equilibrium phase fractions.' });
  expect(JSON.parse(vi.mocked(apiRequest).mock.calls[1][1]!.body as string)).toEqual({ content: 'Plot equilibrium phase fractions.' });
  await expect(sendChatSessionMessage('s', { content: 'Both', referenceSelection: ALFE_REVIEWED_REFERENCE, resultContext: {} as never })).rejects.toThrow();
  expect(apiRequest).toHaveBeenCalledTimes(2);
});
