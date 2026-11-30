import { afterEach, expect, it, vi } from 'vitest';
import { apiRequest } from '@/lib/apiClient';
import { getResearchInput, importResearchInput, listResearchInputs, parseResearchInputPackage } from '@/lib/api/researchInputs';
import { parseResearchEvidence } from '@/lib/api/researchEvidence';
import { getChatSessionMessages, sendChatSessionMessage } from '@/lib/api/chatSessions';
import { parseChatSessionEvent } from '@/lib/api/resourceEvents';
import { mapApiChatMessages } from '@/components/pages/simulation/simulation2/chatMessageState';
import alfe from './fixtures/researchInputAlfe.json';
import alsi from './fixtures/researchInputAlsi.json';
import review from './fixtures/researchEvidenceReview.json';

vi.mock('@/lib/apiClient', () => ({ apiRequest: vi.fn() }));
afterEach(() => vi.resetAllMocks());
const summary = { analysisId: alfe.analysis_id, contentSha256: 'a'.repeat(64), analysisVersion: '1', sourcesCount: 1, casesCount: 1, claimsCount: 2, createdAt: '2026-11-15T01:00:00Z' };
const selection = { analysisId: summary.analysisId, contentSha256: summary.contentSha256, caseId: 'case-1', claimIds: ['composition'] };
const message = { messageId: 'm', role: 'assistant', status: 'completed', content: 'Draft review', createdAt: summary.createdAt };

it.each([alfe, alsi])('preserves distinct $analysis_id literals, units, source locators and review status', packet => {
  expect(parseResearchInputPackage(packet)).toEqual(packet);
  expect(packet.claims[0].review_status).toBe('unreviewed');
});

it.each(['url', 'credentials', 'duplicate', 'source', 'case', 'page', 'infinity', 'oversize', 'schema'] as const)('rejects malformed or unsafe %s before display', variant => {
  const packet = structuredClone(alfe);
  if (variant === 'url') Object.assign(packet.sources[0], { url: 'javascript:alert(1)' });
  if (variant === 'credentials') Object.assign(packet.sources[0], { url: 'https://user:secret@example.org' });
  if (variant === 'duplicate') packet.claims.push(packet.claims[0]);
  if (variant === 'source') packet.claims[0].source_id = 'missing';
  if (variant === 'case') packet.claims[0].case_id = 'missing';
  if (variant === 'page') packet.claims[0].evidence.page = 0;
  if (variant === 'infinity') Object.assign(packet.claims[0], { normalized_value: Infinity });
  if (variant === 'oversize') packet.claims[0].evidence.quote = 'x'.repeat(4097);
  if (variant === 'schema') packet.schema_version = 'unknown';
  expect(() => parseResearchInputPackage(packet)).toThrow();
});

it('uses owner-scoped routes, rechecks identities and imports bounded original JSON', async () => {
  const controller = new AbortController();
  vi.mocked(apiRequest).mockResolvedValueOnce({ items: [summary] }).mockResolvedValueOnce({ summary, package: alfe }).mockResolvedValueOnce(summary);
  expect(await listResearchInputs('s/x', controller.signal)).toEqual([summary]);
  expect(apiRequest).toHaveBeenLastCalledWith('/api/v1/chat-sessions/s%2Fx/research-inputs', { signal: controller.signal, cache: 'no-store', timeoutMs: 60000 });
  expect((await getResearchInput('s/x', alfe.analysis_id, controller.signal)).package).toEqual(alfe);
  const file = { size: JSON.stringify(alfe).length, text: async () => JSON.stringify(alfe) } as File;
  await importResearchInput('s/x', file, controller.signal);
  expect(JSON.parse(vi.mocked(apiRequest).mock.calls[2][1]!.body as string)).toEqual(alfe);
  await expect(importResearchInput('s', { size: 131073 } as File)).rejects.toThrow('128 KiB');
  vi.mocked(apiRequest).mockResolvedValue({ summary: { ...summary, analysisId: 'other' }, package: alfe });
  await expect(getResearchInput('s', alfe.analysis_id)).rejects.toThrow('identity');
});

it('freezes only a selected identity and preserves ordinary chat request shape', async () => {
  vi.mocked(apiRequest).mockResolvedValueOnce({ summary, package: alfe }).mockResolvedValue({ userMessage: { ...message, role: 'user', status: 'pending' }, assistantMessage: null, simulationDraft: null });
  await sendChatSessionMessage('s', { content: 'Prepare a draft.', researchSelection: selection });
  expect(JSON.parse(vi.mocked(apiRequest).mock.calls[1][1]!.body as string)).toEqual({ content: 'Prepare a draft.', researchSelection: selection });
  await sendChatSessionMessage('s', { content: 'Plot equilibrium fractions.' });
  expect(JSON.parse(vi.mocked(apiRequest).mock.calls[2][1]!.body as string)).toEqual({ content: 'Plot equilibrium fractions.' });
  await expect(sendChatSessionMessage('s', { content: 'Conflict', researchSelection: selection, resultContext: {} as never })).rejects.toThrow();
  await expect(sendChatSessionMessage('s', { content: 'Conflict', researchSelection: selection, referenceSelection: {} as never })).rejects.toThrow();
  expect(apiRequest).toHaveBeenCalledTimes(3);
});

it('does not submit an ordinary message when source preflight is unsupported or no longer matches', async () => {
  vi.mocked(apiRequest).mockRejectedValueOnce(new Error('404'));
  await expect(sendChatSessionMessage('s', { content: 'Source draft', researchSelection: selection })).rejects.toThrow();
  vi.mocked(apiRequest).mockResolvedValueOnce({ summary: { ...summary, contentSha256: 'b'.repeat(64) }, package: alfe });
  await expect(sendChatSessionMessage('s', { content: 'Source draft', researchSelection: selection })).rejects.toThrow();
  expect(vi.mocked(apiRequest).mock.calls.every(([, options]) => options?.method !== 'POST')).toBe(true);
});

it('preserves the optional research receipt across history, websocket and view mapping', async () => {
  const item = { ...message, researchEvidence: { status: 'recorded' } };
  vi.mocked(apiRequest).mockResolvedValue({ items: [item] });
  expect(mapApiChatMessages((await getChatSessionMessages('s')).items)[0].researchEvidence).toEqual({ status: 'recorded' });
  const event = parseChatSessionEvent({ type: 'updated', channel: 'messages', resourceId: 's', sequence: 1, occurredAt: message.createdAt, data: { items: [item] } }, 's');
  if (event.type !== 'updated') throw new Error('Expected update');
  expect(mapApiChatMessages(event.data.items)[0].researchEvidence).toEqual({ status: 'recorded' });
  vi.mocked(apiRequest).mockResolvedValue({ items: [{ ...item, researchEvidence: { status: 'unknown' } }] });
  expect((await getChatSessionMessages('s')).items[0]).toMatchObject({ content: message.content });
  expect((await getChatSessionMessages('s')).items[0].researchEvidence).toBeUndefined();
});

it('shows bound review provenance without promoting imported claims to reviewed papers', () => {
  expect(parseResearchEvidence({ status: 'available', review }).review?.parameters[0].provenance_kind).toBe('imported_claim');
  expect(parseResearchEvidence({ status: 'not_available', review: null }).review).toBeNull();
  expect(() => parseResearchEvidence({ status: 'not_available', review })).toThrow();
  expect(() => parseResearchEvidence({ status: 'available', review: { ...review, selected_case_id: 'other' } })).toThrow();
  const mismatch = structuredClone(review); mismatch.parameters[0].source_ids = ['missing'];
  expect(() => parseResearchEvidence({ status: 'stale', review: mismatch })).toThrow();
});

it('posts the exact external analysis text and uses the identity returned by the importer', async () => {
  const external = JSON.stringify({
    schema_version: '1.0', paper: { title: 'Casting study' }, alloys: [{ id: 'Al-2.5Fe' }],
    extracted_values: [{ id: 'slow', original_value: 0.5, original_unit: 'K/h' }],
  }, null, 2) + '\n';
  vi.mocked(apiRequest).mockResolvedValueOnce(summary);
  const file = { size: external.length, text: async () => external } as File;
  expect(await importResearchInput('s', file)).toEqual(summary);
  expect(vi.mocked(apiRequest).mock.calls[0][1]?.body).toBe(external);
});

it.each(['{', '{"schema_version":"1.0","paper":{},"alloys":[]}', '{"schema_version":"0.1"}'])(
  'rejects an unreadable or unrecognized file before sending it: %s', async text => {
    await expect(importResearchInput('s', { size: text.length, text: async () => text } as File))
      .rejects.toMatchObject({ kind: 'format' });
    expect(apiRequest).not.toHaveBeenCalled();
  },
);
