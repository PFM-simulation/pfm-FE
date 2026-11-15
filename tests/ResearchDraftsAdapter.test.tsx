import { afterEach, expect, it, vi } from 'vitest';
import { apiRequest } from '@/lib/apiClient';
import { applyResearchDraft, parseResearchDraftStatus } from '@/lib/api/researchDrafts';
import { isResearchDraftReviewRequest, parseResearchDraftReview } from '@/lib/api/researchDraftReview';
import { getChatSessionMessages, sendChatSessionMessage } from '@/lib/api/chatSessions';
import { parseChatSessionEvent } from '@/lib/api/resourceEvents';
import { mapApiChatMessages } from '@/components/pages/simulation/simulation2/chatMessageState';
vi.mock('@/lib/apiClient', () => ({ apiRequest: vi.fn() }));
afterEach(() => vi.resetAllMocks());
const hash = 'a'.repeat(64), saved = 'b'.repeat(64);
const request = { messageId: 'draft-1', parameterSnapshotSha256: hash, temperatureMinK: 400, temperatureMaxK: 1200, temperaturePoints: 41, pressurePa: 101325 };
const draft = { status: 'available', simulationId: 'sim', parameterSnapshotSha256: hash, expectedStateSha256: saved, runtimeReleaseId: 'c'.repeat(64) };
const simulation = { simulationId: 'sim', chatSessionId: 'session', title: 'Draft', status: 'draft', parameters: { parameters: [{ inputName: 'WF2', value: '0.016' }] }, isExecutable: false, missingFields: ['executionPreparation'], createdAt: '2026-11-16T00:00:00Z', updatedAt: '2026-11-16T00:00:00Z', executionPreparation: { state: 'unprepared', snapshotFingerprint: saved, preparationId: null, tdbFile: null, mpiNodes: [], requiredReviewInputNames: [] } };
const message = { messageId: 'review-1', role: 'assistant', status: 'completed', content: 'Review', createdAt: simulation.createdAt, researchDraftReview: { status: 'recorded' } };

it.each(['draft', 'ready', 'running', 'completed'])('accepts authoritative %s application/repeat responses without claiming no past run', async status => {
  const prepared = status !== 'draft';
  const response = { ...simulation, status, isExecutable: prepared, executionPreparation: prepared ? { ...simulation.executionPreparation, state: 'prepared', preparationId: 'prep', tdbFile: 'AlFe.TDB' } : simulation.executionPreparation };
  vi.mocked(apiRequest).mockResolvedValue(response);
  expect(await applyResearchDraft('session', 'draft/1', { parameterSnapshotSha256: hash, expectedStateSha256: saved })).toEqual(response);
  expect(vi.mocked(apiRequest).mock.calls[0][0]).toBe('/api/v1/chat-sessions/session/messages/draft%2F1/research-draft/application');
  expect(JSON.parse(vi.mocked(apiRequest).mock.calls[0][1]!.body as string)).toEqual({ parameterSnapshotSha256: hash, expectedStateSha256: saved });
});

it('rejects wrong session or an unbound saved result and never accepts malformed ready states', async () => {
  vi.mocked(apiRequest).mockResolvedValue({ ...simulation, chatSessionId: 'other' });
  await expect(applyResearchDraft('session', 'draft-1', { parameterSnapshotSha256: hash, expectedStateSha256: saved })).rejects.toThrow();
  vi.mocked(apiRequest).mockResolvedValue({ ...simulation, executionPreparation: null });
  await expect(applyResearchDraft('session', 'draft-1', { parameterSnapshotSha256: hash, expectedStateSha256: saved })).rejects.toThrow();
  expect(() => parseResearchDraftStatus({ status: 'available' })).toThrow();
  expect(() => parseResearchDraftStatus({ ...draft, status: 'applied' })).toThrow();
});

it.each(['available', 'stale', 'applied'])('reviews the exact %s original draft with exclusive metadata and no composition override', async status => {
  vi.mocked(apiRequest).mockResolvedValueOnce({ ...draft, status, ...(status === 'applied' ? { appliedSnapshotFingerprint: saved } : {}) }).mockResolvedValueOnce({ userMessage: { ...message, role: 'user', status: 'pending' }, assistantMessage: null, simulationDraft: null });
  await sendChatSessionMessage('session', { content: 'Review this original draft.', researchDraftReview: request });
  expect(JSON.parse(vi.mocked(apiRequest).mock.calls[1][1]!.body as string)).toEqual({ content: 'Review this original draft.', researchDraftReview: request });
  await expect(sendChatSessionMessage('session', { content: 'ambiguous', researchDraftReview: request, researchSelection: {} as never })).rejects.toThrow();
  await expect(sendChatSessionMessage('session', { content: 'ambiguous', researchDraftReview: request, referenceSelection: {} as never })).rejects.toThrow();
  await expect(sendChatSessionMessage('session', { content: 'ambiguous', researchDraftReview: request, resultContext: {} as never })).rejects.toThrow();
  expect(apiRequest).toHaveBeenCalledTimes(2);
});

it('does not post a review when the API lacks the feature or the frozen identity changed', async () => {
  vi.mocked(apiRequest).mockRejectedValueOnce(new Error('404'));
  await expect(sendChatSessionMessage('session', { content: 'review', researchDraftReview: request })).rejects.toThrow();
  vi.mocked(apiRequest).mockResolvedValueOnce({ ...draft, parameterSnapshotSha256: 'f'.repeat(64) });
  await expect(sendChatSessionMessage('session', { content: 'review', researchDraftReview: request })).rejects.toThrow();
  expect(vi.mocked(apiRequest).mock.calls.every(([, options]) => options?.method !== 'POST')).toBe(true);
});

it('bounds the scientific request range and point count before network activity', () => {
  expect(isResearchDraftReviewRequest(request)).toBe(true);
  for (const update of [{ temperatureMinK: 0 }, { temperatureMaxK: 400 }, { temperatureMaxK: 20001 }, { temperaturePoints: 1 }, { temperaturePoints: 122 }, { temperaturePoints: 2.5 }, { pressurePa: 0 }, { pressurePa: Infinity }]) expect(isResearchDraftReviewRequest({ ...request, ...update })).toBe(false);
});

it('restores review receipts through HTTP history and live events without inferring them from prose', async () => {
  vi.mocked(apiRequest).mockResolvedValue({ items: [message] });
  expect(mapApiChatMessages((await getChatSessionMessages('session')).items)[0].researchDraftReview).toEqual({ status: 'recorded' });
  const event = parseChatSessionEvent({ type: 'updated', channel: 'messages', resourceId: 'session', sequence: 1, occurredAt: message.createdAt, data: { items: [message] } }, 'session');
  if (event.type !== 'updated') throw new Error('Expected update');
  expect(mapApiChatMessages(event.data.items)[0].researchDraftReview).toEqual({ status: 'recorded' });
  vi.mocked(apiRequest).mockResolvedValue({ items: [{ ...message, researchDraftReview: { status: 'unknown' } }] });
  expect((await getChatSessionMessages('session')).items[0].researchDraftReview).toBeUndefined();
});

it('rejects detached or malformed thermodynamic evidence before rendering', () => {
  const review = { schema_version: 'pfm.research_draft_review_result.v1', binding: { session_id: 'session', message_id: 'draft-1', simulation_id: 'sim', analysis_id: 'analysis', content_sha256: hash, parameter_snapshot_sha256: saved, runtime_release_id: hash }, status: 'completed', read_only: true, runtime: {}, input_summary: {}, findings: [], thermodynamic_result: {}, thermodynamic_result_sha256: hash, limitations: [] };
  expect(parseResearchDraftReview({ status: 'available', review }, 'session').review).toEqual(review);
  expect(() => parseResearchDraftReview({ status: 'available', review }, 'other')).toThrow();
  expect(() => parseResearchDraftReview({ status: 'available', review: { ...review, read_only: false } }, 'session')).toThrow();
  expect(() => parseResearchDraftReview({ status: 'not_available', review }, 'session')).toThrow();
});
