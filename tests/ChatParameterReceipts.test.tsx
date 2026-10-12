import { afterEach, expect, it, vi } from 'vitest';
import { apiRequest } from '@/lib/apiClient';
import { getChatSessionMessages, type ChatMessage } from '@/lib/api/chatSessions';
import { parseChatSessionEvent } from '@/lib/api/resourceEvents';
import { getLatestAppliedChatMessage, isParameterDraftSupersededByChat } from '@/components/pages/simulation/simulation2/chatParameterReceipts';
import { usePfmParameterDraftStore } from '@/components/simulation/sessions/usePfmParameterDraftStore';
import { getEditableCanonicalSimulationParameters } from '@/components/pages/simulation/simulation2/simulationParameterMappers';
import { parameterSnapshot } from './fixtures/parameterContract';

vi.mock('@/lib/apiClient', async importOriginal => ({ ...await importOriginal<object>(), apiRequest: vi.fn() }));
afterEach(() => { usePfmParameterDraftStore.getState().resetPfmParameterDraftStore(); sessionStorage.clear(); });

const receipt = (messageId = 'apply-new', createdAt = '2026-10-12T12:00:00Z'): ChatMessage => ({
  messageId, createdAt, role: 'assistant', status: 'completed', content: '입력에 반영했습니다.',
  simulationDraft: { simulationId: 'sim', status: 'draft', backendAction: 'UPDATE_DRAFT', draftUpdateAllowed: true,
    requiresUserConfirmation: false, duplicateDecision: null, duplicateSignature: null, existingExperiment: null, draftUpdateFailureReason: null },
});
const params = getEditableCanonicalSimulationParameters(parameterSnapshot([['COOLRATE', '-10']]))!;

it('preserves the same optional successful receipt through HTTP and WebSocket contracts', async () => {
  vi.mocked(apiRequest).mockResolvedValue({ items: [receipt()] });
  expect((await getChatSessionMessages('session')).items[0].simulationDraft).toEqual(receipt().simulationDraft);
  const event = parseChatSessionEvent({ type: 'snapshot', channel: 'messages', resourceId: 'session', sequence: 1,
    occurredAt: '2026-10-12T12:00:00Z', data: { items: [receipt()] } }, 'session');
  expect(event.type === 'snapshot' && event.data.items[0].simulationDraft).toEqual(receipt().simulationDraft);
});

it.each([
  { role: 'user' }, { status: 'pending' }, { simulationDraft: null },
  { simulationDraft: { ...receipt().simulationDraft, draftUpdateAllowed: false } },
  { simulationDraft: { ...receipt().simulationDraft, requiresUserConfirmation: true } },
  { simulationDraft: { ...receipt().simulationDraft, backendAction: 'EXECUTE' } },
])('does not infer a write from optional invalid/read-only metadata %j', async changes => {
  vi.mocked(apiRequest).mockResolvedValue({ items: [{ ...receipt(), ...changes }] });
  const items = (await getChatSessionMessages('session')).items;
  expect(items[0].content).toBe('입력에 반영했습니다.');
  expect(getLatestAppliedChatMessage(items, 'sim')).toBeNull();
});

it('selects the newest matching simulation receipt regardless of response ordering', () => {
  const old = receipt('apply-old', '2026-10-11T12:00:00Z');
  expect(getLatestAppliedChatMessage([receipt(), old], 'sim')?.messageId).toBe('apply-new');
  expect(getLatestAppliedChatMessage([old, receipt()], 'sim')?.messageId).toBe('apply-new');
  expect(getLatestAppliedChatMessage([receipt()], 'different-sim')).toBeNull();
});

it('replaces a draft superseded while offline, but preserves post-apply manual edits and legacy drafts', async () => {
  const store = usePfmParameterDraftStore.getState();
  store.activatePfmParameterDraftOwner('owner');
  store.setParameterDraft('sim', params, 'apply-old');
  await usePfmParameterDraftStore.persist.rehydrate();
  expect(isParameterDraftSupersededByChat(store.getParameterDraft('sim'), receipt())).toBe(true);
  store.setParameterDraft('sim', params, 'apply-new');
  await usePfmParameterDraftStore.persist.rehydrate();
  expect(isParameterDraftSupersededByChat(store.getParameterDraft('sim'), receipt())).toBe(false);
  expect(isParameterDraftSupersededByChat(store.getParameterDraft('sim'), null)).toBe(false);
  expect(isParameterDraftSupersededByChat({ params, updatedAt: Date.now() }, receipt())).toBe(false);
  expect(isParameterDraftSupersededByChat({ params, updatedAt: Date.now(), appliedChatMessageId: null }, receipt())).toBe(true);
  store.activatePfmParameterDraftOwner('different-owner');
  expect(store.getParameterDraft('sim')).toBeNull();
});
