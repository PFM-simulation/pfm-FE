import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiRequest } from '@/lib/apiClient';
import { createFeedbackComment, deleteFeedbackComment, listFeedbackComments, updateFeedbackComment, type FeedbackComment } from '@/lib/api/feedbackDiscussion';
import { FeedbackComments } from '@/components/pages/simulation/feedback/FeedbackComments';
import { useFeedbackEditor } from '@/components/pages/simulation/feedback/useFeedbackEditor';
import { useFeedbackComments } from '@/components/pages/simulation/feedback/useFeedbackComments';
import type { FeedbackForm } from '@/lib/api/feedbackForms';

vi.mock('@/lib/apiClient', async original => ({ ...await original<typeof import('@/lib/apiClient')>(), apiRequest: vi.fn() }));
const user = { userId: 'owner', role: 'kmu_cmsl' };
const form: FeedbackForm = { formId: 'board', folderId: 'folder', name: '게시판', description: null, allowedRoles: ['KMU_CMSL'], createdBy: 'owner', updatedBy: 'owner', columns: [], createdAt: '', updatedAt: '' };
const comment = (rowId: string | null, content = '의견', authorUserId = 'owner'): FeedbackComment => ({ commentId: 'comment', formId: 'board', rowId, authorUserId, authorUserName: '홍길동', content, attachmentIds: [], createdAt: '2026-09-20T00:00:00Z', updatedAt: '2026-09-20T00:00:00Z' });
const pageOf = (items: FeedbackComment[], page = 1, total = items.length) => ({ items, page, size: 20, total });
const makeClient = () => new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
beforeEach(() => { vi.clearAllMocks(); vi.mocked(apiRequest).mockResolvedValue(pageOf([])); });
afterEach(() => cleanup());

describe('post-scoped feedback comments', () => {
  it.each([null, 'row-one'])('shows server names in scope %s while ownership still uses IDs', async rowId => {
    const own = comment(rowId, '본인 댓글');
    const other = { ...comment(rowId, '동명이인 댓글', 'other'), commentId: 'other-comment' };
    vi.mocked(apiRequest).mockResolvedValue(pageOf([own, other]));
    render(<QueryClientProvider client={makeClient()}><FeedbackComments user={user} form={form} rowId={rowId} /></QueryClientProvider>);
    await screen.findByText('동명이인 댓글');
    expect(screen.getAllByText(/홍길동/)).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: '댓글 수정' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: '댓글 삭제' })).toHaveLength(1);
    expect(screen.queryByText(/연구자 other|내 글/)).toBeNull();
  });

  it('uses encoded row paths for all operations, with no row identity added to the body', async () => {
    const body = { content: '댓글', attachmentIds: ['file-id'] };
    await listFeedbackComments('board/name', 2, 'row/id');
    await createFeedbackComment('board/name', body, 'row/id');
    await updateFeedbackComment('board/name', 'comment/id', body, 'row/id');
    await deleteFeedbackComment('board/name', 'comment/id', 'row/id');
    expect(vi.mocked(apiRequest).mock.calls).toEqual([
      ['/api/v1/feedback-forms/board%2Fname/rows/row%2Fid/comments?page=2&size=20'],
      ['/api/v1/feedback-forms/board%2Fname/rows/row%2Fid/comments', { method: 'POST', body: JSON.stringify(body) }],
      ['/api/v1/feedback-forms/board%2Fname/rows/row%2Fid/comments/comment%2Fid', { method: 'PATCH', body: JSON.stringify(body) }],
      ['/api/v1/feedback-forms/board%2Fname/rows/row%2Fid/comments/comment%2Fid', { method: 'DELETE' }],
    ]);
  });

  it('keeps shared board comments on the original route', async () => {
    await listFeedbackComments('board');
    expect(apiRequest).toHaveBeenCalledWith('/api/v1/feedback-forms/board/comments?page=1&size=20');
  });

  it('saves new post comments with attachments to the fixed target row', async () => {
    const saved = vi.fn();
    const { result } = renderHook(() => useFeedbackEditor(form, { kind: 'comment', rowId: 'row-one' }, saved, vi.fn()));
    act(() => { result.current.setContent('이 글의 댓글'); result.current.setAttachmentIds(['attachment']); });
    await act(async () => { await result.current.save(); });
    expect(apiRequest).toHaveBeenCalledWith('/api/v1/feedback-forms/board/rows/row-one/comments', { method: 'POST', body: JSON.stringify({ content: '이 글의 댓글', attachmentIds: ['attachment'] }) });
    expect(saved).toHaveBeenCalledOnce();
  });

  it('saves slide comments with explicit file and page fields', async () => {
    const saved = vi.fn();
    const { result } = renderHook(() => useFeedbackEditor(form, {
      kind: 'comment', rowId: 'row-one', slide: { attachmentId: 'presentation-id', page: 4 },
    }, saved, vi.fn()));
    act(() => result.current.setContent('네 번째 슬라이드의 수치 확인'));
    await act(async () => { await result.current.save(); });
    expect(apiRequest).toHaveBeenCalledWith('/api/v1/feedback-forms/board/rows/row-one/comments', {
      method: 'POST', body: JSON.stringify({ content: '네 번째 슬라이드의 수치 확인', attachmentIds: [],
        slideAttachmentId: 'presentation-id', slidePage: 4 }),
    });
    expect(saved).toHaveBeenCalledOnce();
  });

  it('opens the referenced PPT page from the full post comment list', async () => {
    const openSlide = vi.fn();
    vi.mocked(apiRequest).mockResolvedValue(pageOf([{ ...comment('row-one', '수정 요청'),
      slideAttachmentId: 'presentation-id', slidePage: 7 }]));
    render(<QueryClientProvider client={makeClient()}><FeedbackComments user={user} form={form} rowId="row-one" onOpenSlide={openSlide} /></QueryClientProvider>);
    fireEvent.click(await screen.findByRole('button', { name: 'PPT 7페이지로 이동' }));
    expect(openSlide).toHaveBeenCalledWith('presentation-id', 7);
    expect(screen.getByText('수정 요청')).not.toBeNull();
  });

  it('refuses to edit a comment through a different row scope', async () => {
    const { result } = renderHook(() => useFeedbackEditor(form, { kind: 'comment', rowId: 'row-two', comment: comment('row-one') }, vi.fn(), vi.fn()));
    await act(async () => { await result.current.save(); });
    expect(apiRequest).not.toHaveBeenCalled();
    expect(result.current.error).toBeInstanceOf(Error);
  });

  it('ignores the previous row response after switching rows', async () => {
    let resolveOld!: (value: unknown) => void;
    vi.mocked(apiRequest).mockImplementation(path => path.includes('/row-one/') ? new Promise(resolve => { resolveOld = resolve; }) : Promise.resolve(pageOf([comment('row-two', '두 번째 글의 의견')])));
    const client = makeClient();
    const view = render(<QueryClientProvider client={client}><FeedbackComments user={user} form={form} rowId="row-one" /></QueryClientProvider>);
    view.rerender(<QueryClientProvider client={client}><FeedbackComments user={user} form={form} rowId="row-two" /></QueryClientProvider>);
    await screen.findByText('두 번째 글의 의견');
    await act(async () => resolveOld(pageOf([comment('row-one', '늦은 첫 번째 글의 의견')])));
    expect(screen.queryByText('늦은 첫 번째 글의 의견')).toBeNull();
    expect(screen.getByText('두 번째 글의 의견')).not.toBeNull();
  });

  it('resets pagination on a row change and uses that row total', async () => {
    vi.mocked(apiRequest).mockImplementation(path => {
      const rowId = path.includes('/row-one/') ? 'row-one' : 'row-two';
      return Promise.resolve(pageOf([comment(rowId, `${rowId} 의견`)], path.includes('page=2') ? 2 : 1, rowId === 'row-one' ? 21 : 1));
    });
    const client = makeClient();
    const view = render(<QueryClientProvider client={client}><FeedbackComments user={user} form={form} rowId="row-one" /></QueryClientProvider>);
    await screen.findByText('row-one 의견');
    await waitFor(() => expect((screen.getByRole('button', { name: '댓글 다음 페이지' }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByRole('button', { name: '댓글 다음 페이지' }));
    await waitFor(() => expect(apiRequest).toHaveBeenCalledWith('/api/v1/feedback-forms/board/rows/row-one/comments?page=2&size=20'));
    view.rerender(<QueryClientProvider client={client}><FeedbackComments user={user} form={form} rowId="row-two" /></QueryClientProvider>);
    await screen.findByText('row-two 의견');
    expect(screen.getByText('1 / 1')).not.toBeNull();
    expect(apiRequest).toHaveBeenCalledWith('/api/v1/feedback-forms/board/rows/row-two/comments?page=1&size=20');
  });

  it('rejects a response that mixes shared and row comments', async () => {
    vi.mocked(apiRequest).mockResolvedValue(pageOf([comment(null, '공용 댓글')], 1));
    const client = makeClient();
    const { result } = renderHook(() => useFeedbackComments(user, 'board', 'row-one'), { wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> });
    await waitFor(() => expect(result.current.query.isError).toBe(true));
    expect(result.current.query.data).toBeUndefined();
  });

  it('blocks non-author and wrong-row deletions, even for admins', async () => {
    const client = makeClient();
    const { result } = renderHook(() => useFeedbackComments({ ...user, role: 'admin' }, 'board', 'row-one'), { wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> });
    await waitFor(() => expect(result.current.query.isSuccess).toBe(true));
    await act(async () => { await result.current.remove(comment('row-one', '타인 댓글', 'other')); await result.current.remove(comment('row-two')); });
    expect(vi.mocked(apiRequest).mock.calls.every(([, options]) => !options?.method)).toBe(true);
  });

  it('keeps a failed comment draft and never falls back to shared comments', async () => {
    vi.mocked(apiRequest).mockRejectedValue(new Error('NOT_FOUND'));
    const saved = vi.fn();
    const { result } = renderHook(() => useFeedbackEditor(form, { kind: 'comment', rowId: 'deleted-row' }, saved, vi.fn()));
    act(() => result.current.setContent('보존할 댓글'));
    await act(async () => { await result.current.save(); });
    expect(result.current.content).toBe('보존할 댓글');
    expect(saved).not.toHaveBeenCalled();
    expect(apiRequest).toHaveBeenCalledTimes(1);
    expect(vi.mocked(apiRequest).mock.calls[0][0]).toContain('/rows/deleted-row/comments');
  });
});
