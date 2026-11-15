import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { apiRequest } from '@/lib/apiClient';
import { replaceFeedbackMentions, type FeedbackMentionUser } from '@/lib/api/feedbackMentions';
import type { FeedbackForm } from '@/lib/api/feedbackForms';
import { FeedbackMentionPicker } from '@/components/pages/simulation/feedback/FeedbackMentionPicker';
import { useFeedbackEditor } from '@/components/pages/simulation/feedback/useFeedbackEditor';
import { useFeedbackMentionDraft } from '@/components/pages/simulation/feedback/useFeedbackMentionDraft';

vi.mock('@/lib/apiClient', async original => ({ ...await original<typeof import('@/lib/apiClient')>(), apiRequest: vi.fn() }));
const recipient = { userId: '11111111-1111-4111-8111-111111111111', displayName: '연구자', loginId: 'researcher' };
const form: FeedbackForm = { formId: 'board', folderId: 'folder', name: '게시판', description: null,
  allowedRoles: ['KMU_CMSL'], createdBy: 'owner', updatedBy: 'owner', columns: [], createdAt: '', updatedAt: '' };
beforeEach(() => { vi.resetAllMocks(); });
afterEach(cleanup);

it('uses scoped encoded resources and sends only selected account IDs', async () => {
  vi.mocked(apiRequest).mockResolvedValue([]);
  await replaceFeedbackMentions('form/id', { rowId: 'row/id', commentId: 'comment/id' }, [recipient.userId]);
  expect(apiRequest).toHaveBeenCalledWith('/api/v1/feedback-forms/form%2Fid/rows/row%2Fid/comments/comment%2Fid/mentions', {
    method: 'PUT', body: JSON.stringify({ userIds: [recipient.userId] }), timeoutMs: 120_000,
  });
});

it('searches and selects with the keyboard and removes a tag without exposing an email', async () => {
  vi.mocked(apiRequest).mockResolvedValue([recipient]);
  function Picker() {
    const [selected, setSelected] = useState<FeedbackMentionUser[]>([]);
    return <FeedbackMentionPicker formId="board" selected={selected} onChange={setSelected} />;
  }
  render(<Picker />);
  const input = screen.getByRole('combobox', { name: '태그할 사용자 검색' });
  fireEvent.change(input, { target: { value: '@연구' } });
  await screen.findByRole('option');
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(screen.getByRole('list', { name: '태그한 사용자' }).textContent).toContain('@연구자');
  expect(screen.queryByRole('option')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: '연구자 태그 삭제' }));
  expect(screen.queryByRole('list', { name: '태그한 사용자' })).toBeNull();
  expect(document.body.textContent).not.toContain('@example');
});

it('retains a saved comment on email failure and retries without creating it again', async () => {
  let attempts = 0;
  vi.mocked(apiRequest).mockImplementation(async (path, options) => {
    if (options?.method === 'POST') return { commentId: 'saved-comment' };
    if (options?.method === 'PUT') return [{ ...recipient, notificationStatus: ++attempts === 1 ? 'failed' : 'sent' }];
    throw new Error(`Unexpected ${path}`);
  });
  const onSaved = vi.fn();
  const { result } = renderHook(() => useFeedbackEditor(form, { kind: 'comment', rowId: 'row' }, onSaved, vi.fn()));
  act(() => { result.current.setContent('확인 부탁드립니다'); result.current.mentions.setSelected([recipient]); });
  await act(async () => result.current.save());
  expect(result.current.isContentSaved).toBe(true);
  expect(result.current.isNotificationPending).toBe(true);
  expect(result.current.error).toBeInstanceOf(Error);
  expect(onSaved).not.toHaveBeenCalled();
  await act(async () => result.current.save());
  expect(onSaved).toHaveBeenCalledOnce();
  expect(vi.mocked(apiRequest).mock.calls.filter(([, options]) => options?.method === 'POST')).toHaveLength(1);
  expect(vi.mocked(apiRequest).mock.calls.filter(([, options]) => options?.method === 'PUT')).toHaveLength(2);
});

it('can remove newly persisted tags after a failed notification', async () => {
  vi.mocked(apiRequest).mockResolvedValueOnce([{ ...recipient, notificationStatus: 'failed' }]).mockResolvedValueOnce([]);
  const { result } = renderHook(() => useFeedbackMentionDraft('board'));
  act(() => result.current.setSelected([recipient]));
  await act(async () => { await expect(result.current.save({ rowId: 'row' })).rejects.toThrow(); });
  act(() => result.current.setSelected([]));
  await act(async () => result.current.save({ rowId: 'row' }));
  expect(vi.mocked(apiRequest).mock.calls[1][1]?.body).toBe(JSON.stringify({ userIds: [] }));
});

it('clears possibly saved tags after a lost PUT response', async () => {
  vi.mocked(apiRequest).mockRejectedValueOnce(new Error('network timeout')).mockResolvedValueOnce([]);
  const { result } = renderHook(() => useFeedbackMentionDraft('board'));
  act(() => result.current.setSelected([recipient]));
  await act(async () => { await expect(result.current.save({ rowId: 'row' })).rejects.toThrow(); });
  act(() => result.current.setSelected([]));
  await act(async () => result.current.save({ rowId: 'row' }));
  expect(vi.mocked(apiRequest).mock.calls[1][1]?.body).toBe(JSON.stringify({ userIds: [] }));
});

it('preserves stored tags on reopen and blocks saves when their initial load fails', async () => {
  vi.mocked(apiRequest).mockRejectedValueOnce(new Error('목록 오류')).mockResolvedValueOnce([{ ...recipient, notificationStatus: 'sent' }]);
  const { result } = renderHook(() => useFeedbackMentionDraft('board', { rowId: 'row' }));
  await waitFor(() => expect(result.current.loadError).toBeInstanceOf(Error));
  await expect(result.current.save({ rowId: 'row' })).rejects.toThrow();
  expect(apiRequest).toHaveBeenCalledTimes(1);
  act(() => result.current.retryLoad());
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.selected[0].userId).toBe(recipient.userId);
});

it('keeps only the latest candidate search results', async () => {
  let resolveOld!: (value: unknown) => void;
  vi.mocked(apiRequest).mockImplementationOnce(() => new Promise(resolve => { resolveOld = resolve; }))
    .mockResolvedValueOnce([{ ...recipient, userId: 'new-user', displayName: '새 사용자' }]);
  render(<FeedbackMentionPicker formId="board" selected={[]} onChange={vi.fn()} />);
  const input = screen.getByRole('combobox');
  fireEvent.change(input, { target: { value: 'old' } });
  await waitFor(() => expect(apiRequest).toHaveBeenCalledOnce());
  fireEvent.change(input, { target: { value: 'new' } });
  await screen.findByRole('button', { name: /새 사용자/ });
  await act(async () => resolveOld([recipient]));
  expect(screen.queryByRole('button', { name: /^연구자/ })).toBeNull();
});
