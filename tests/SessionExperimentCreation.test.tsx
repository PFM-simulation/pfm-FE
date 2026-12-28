import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ApiError, apiRequest } from '@/lib/apiClient';
import { notifyAuthSessionChanged } from '@/lib/authSessionEvents';
import { createNamedChatSession } from '@/components/simulation/sessions/sessionCreationService';
import { CreateChatSessionDialog } from '@/components/simulation/sessions/CreateChatSessionDialog';
import type { FeedbackForm } from '@/lib/api/feedbackForms';

vi.mock('@/lib/apiClient', async original => ({ ...await original<typeof import('@/lib/apiClient')>(), apiRequest: vi.fn() }));
vi.mock('@/components/providers/LanguageProvider', () => ({ useOptionalLanguage: () => ({ t: (key: string) => key }) }));
const stamp = '2026-12-21T00:00:00Z';
const session = { sessionId: 'session-1', title: 'Al-Si 실험', status: 'active', linkedSimulationId: null, createdAt: stamp, updatedAt: stamp };
const form: FeedbackForm = {
  formId: 'experiments', folderId: 'root', name: '실험 게시판', boardKind: 'experiment',
  description: null, allowedRoles: ['USER', 'ADMIN', 'KMU_CMSL'], createdBy: 'user', updatedBy: 'user', createdAt: stamp, updatedAt: stamp,
  columns: ['제목', '내용', '웹사이트 주소', '코드 버전'].map((name, index) => ({ columnId: String(index), name, dataType: 'text',
    description: null, isRequired: index < 2, displayOrder: index, createdAt: stamp, updatedAt: stamp })),
};
const posts = () => vi.mocked(apiRequest).mock.calls.filter(([path, options]) => path.endsWith('/rows') && options?.method === 'POST');
let forms: FeedbackForm[];
let postFailure: boolean;
let active: boolean;
let onList: () => void;
const create = (publish = true) => createNamedChatSession('Al-Si 실험', publish, 'https://cmsl.example', () => active);
beforeEach(() => {
  forms = [form]; postFailure = false; active = true; onList = () => {};
  vi.mocked(apiRequest).mockImplementation(async (path, options) => {
    if (path === '/api/v1/chat-sessions') return session;
    if (path === '/api/v1/experiment-quality/capabilities') return {sessionLinking: true, automaticEvaluation: true, executionFileSharing: true};
    if (path.startsWith('/api/v1/feedback-forms?')) { onList(); return { items: forms, page: 1, size: 100, total: forms.length }; }
    if (path === '/api/v1/feedback-forms' && options?.method === 'POST') return form;
    if (path === '/api/v1/feedback-forms/experiments') return forms[0];
    if (path.endsWith('/rows')) { if (postFailure) throw new Error('POST response lost'); return { rowId: 'post-1' }; }
    throw new Error('Unexpected request: ' + path);
  });
});
afterEach(() => { cleanup(); vi.resetAllMocks(); });

it('creates one experiment with the persisted session title and navigable session link', async () => {
  expect(await create()).toEqual({ session, publication: 'created' });
  expect(posts()).toHaveLength(1);
  const { values, linkedSessionId, shareExecutionFiles } = JSON.parse(posts()[0][1]!.body as string);
  expect(linkedSessionId).toBe(session.sessionId);
  expect(shareExecutionFiles).toBe(true);
  expect(values['1']).toContain('통합 CSV');
  expect(values['0']).toBe(session.title);
  expect(values['2']).toBe('https://cmsl.example/simulation2?session=session-1');
  expect(values['3']).toBe(''); // No invented solver version before any run exists.
  expect(vi.mocked(apiRequest).mock.calls.some(([path]) => /derived-outputs|\/jobs/.test(path))).toBe(false);
});
it('does not read or write the board when unchecked', async () => {
  expect(await create(false)).toEqual({ session, publication: 'skipped' });
  expect(apiRequest).toHaveBeenCalledTimes(1);
});
it('creates the shared root board with server-owned fields if it does not exist', async () => {
  forms = [];
  expect((await create())?.publication).toBe('created');
  const call = vi.mocked(apiRequest).mock.calls.find(([path]) => path === '/api/v1/feedback-forms')!;
  expect(JSON.parse(call[1]!.body as string)).toMatchObject({ boardKind: 'experiment', name: '실험 게시판', allowedRoles: ['USER', 'ADMIN', 'KMU_CMSL'] });
  expect(vi.mocked(apiRequest).mock.calls.some(([path]) => path.endsWith('/columns'))).toBe(false);
});
it('keeps the created session and does not retry after an uncertain post response', async () => {
  postFailure = true;
  expect(await create()).toEqual({ session, publication: 'unconfirmed' });
  expect(posts()).toHaveLength(1);
  expect(vi.mocked(apiRequest).mock.calls.filter(([path]) => path === '/api/v1/chat-sessions')).toHaveLength(1);
});
it('does not create a post after a session creation failure', async () => {
  vi.mocked(apiRequest).mockRejectedValueOnce(new Error('session failed'));
  await expect(create()).rejects.toThrow('session failed');
  expect(apiRequest).toHaveBeenCalledTimes(1);
});
it.each(['missing link', 'duplicate title', 'custom required field'])('preserves the session on an incompatible board schema: %s', async scenario => {
  forms = [{ ...form, columns: scenario === 'missing link' ? form.columns.filter(column => column.name !== '웹사이트 주소')
    : [...form.columns, { ...form.columns[0], columnId: 'extra', name: scenario === 'duplicate title' ? '제목' : '필수 항목' }] }];
  expect(await create()).toEqual({ session, publication: 'unconfirmed' });
  expect(posts()).toHaveLength(0);
});
it.each(['unmounted', 'account changed'])('stops follow-up writes when context is invalidated: %s', async reason => {
  forms = [];
  onList = () => { if (reason === 'unmounted') active = false; else notifyAuthSessionChanged(); };
  expect(await create()).toBeNull();
  expect(vi.mocked(apiRequest).mock.calls.filter(([, options]) => options?.method === 'POST')).toHaveLength(1);
});
it('does nothing if creation belongs to an already inactive view', async () => {
  active = false;
  expect(await create()).toBeNull();
  expect(apiRequest).not.toHaveBeenCalled();
});

it('defaults the modal to checked, allows opt-out and resets on a fresh opening', async () => {
  const onCreate = vi.fn();
  const props = { open: true, creating: false, error: null, onCreate, onOpenChange: vi.fn() };
  const view = render(<CreateChatSessionDialog {...props} />);
  const checkbox = screen.getByRole('checkbox');
  expect(checkbox).toHaveProperty('checked', true);
  fireEvent.click(checkbox);
  fireEvent.change(screen.getByRole('textbox'), { target: { value: '  테스트  ' } });
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'simulation2.sessionCreate.submit' })));
  expect(onCreate).toHaveBeenCalledWith('테스트', false);
  view.rerender(<CreateChatSessionDialog {...props} open={false} />);
  view.rerender(<CreateChatSessionDialog {...props} />);
  expect(screen.getByRole('checkbox')).toHaveProperty('checked', true);
});
it('blocks duplicate submits even before the parent updates its creating prop', async () => {
  let finish!: () => void;
  const onCreate = vi.fn(() => new Promise<void>(resolve => { finish = resolve; }));
  render(<CreateChatSessionDialog open creating={false} error={null} onCreate={onCreate} onOpenChange={vi.fn()} />);
  const title = screen.getByRole('textbox');
  fireEvent.change(title, { target: { value: '실험' } });
  fireEvent.submit(title.closest('form')!);
  fireEvent.submit(title.closest('form')!);
  expect(onCreate).toHaveBeenCalledTimes(1);
  expect(onCreate).toHaveBeenCalledWith('실험', true);
  await act(async () => finish());
});

it('continues report linking without sharing files on a report-only server', async () => {
  vi.mocked(apiRequest).mockResolvedValueOnce(session).mockResolvedValueOnce({sessionLinking: true, automaticEvaluation: true});
  expect((await create())?.publication).toBe('legacy');
  const body = JSON.parse(posts()[0][1]!.body as string);
  expect(body.linkedSessionId).toBe(session.sessionId);
  expect(body).not.toHaveProperty('shareExecutionFiles');
});
it('keeps legacy publication on an older API and does not pretend automatic linking succeeded', async () => {
  vi.mocked(apiRequest).mockResolvedValueOnce(session).mockRejectedValueOnce(new ApiError(404, {error: {code: 'NOT_FOUND', message: 'not found'}}));
  expect((await create())?.publication).toBe('legacy');
  expect(JSON.parse(posts()[0][1]!.body as string)).not.toHaveProperty('linkedSessionId');
});
it('does not downgrade an authentication or network failure to legacy publication', async () => {
  vi.mocked(apiRequest).mockResolvedValueOnce(session).mockRejectedValueOnce(new ApiError(502, {error: {code: 'UNAVAILABLE', message: 'unavailable'}}));
  expect((await create())?.publication).toBe('unconfirmed');
  expect(posts()).toHaveLength(0);
});
