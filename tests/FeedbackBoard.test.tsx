import { act, cleanup, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { apiRequest } from '@/lib/apiClient';
import { FeedbackBoardPage } from '@/components/pages/simulation/feedback/FeedbackBoardPage';
import { boardPostTitle, feedbackAuthorName, parseFeedbackFileIds, validateBoardValues } from '@/components/pages/simulation/feedback/feedbackBoardModel';
import { useFeedbackEditor } from '@/components/pages/simulation/feedback/useFeedbackEditor';
import { useFeedbackBoardManager } from '@/components/pages/simulation/feedback/useFeedbackBoardManager';
import { prepareFeedbackPostForm } from '@/components/pages/simulation/feedback/feedbackPostService';
import { useFeedbackAttachmentDraft } from '@/components/pages/simulation/feedback/useFeedbackAttachmentDraft';
import { FEEDBACK_FILE_MAX_BYTES, uploadFeedbackAttachment } from '@/lib/api/feedbackDiscussion';
import { listFeedbackFormRows, type FeedbackForm } from '@/lib/api/feedbackForms';
import { useFeedbackAttachment } from '@/components/pages/simulation/feedback/useFeedbackAttachment';
import { notifyAuthSessionChanged } from '@/lib/authSessionEvents';
import * as http from '@/lib/api/http';
import * as workflowHelpers from '@/components/pages/simulation/simulation2/workflowHelpers';

vi.mock('@/lib/apiClient', async original => ({ ...await original<typeof import('@/lib/apiClient')>(), apiRequest: vi.fn() }));
vi.mock('next/link', () => ({ default: ({ children, ...props }: React.ComponentProps<'a'>) => <a {...props}>{children}</a> }));
const user = { userId: 'owner', role: 'kmu_cmsl' };
const stamp = '2026-09-18T00:00:00Z';
const form: FeedbackForm = { formId: 'board', folderId: 'folder', name: '임의 연구 게시판', description: null, allowedRoles: ['ADMIN','KMU_CMSL'], createdBy: 'owner', updatedBy: 'owner', createdAt: stamp, updatedAt: stamp,
  columns: [{ columnId: 'title', name: '제목', dataType: 'text', description: null, displayOrder: 0, isRequired: true, createdAt: stamp, updatedAt: stamp }, { columnId: 'content', name: '내용', dataType: 'text', description: null, displayOrder: 1, isRequired: true, createdAt: stamp, updatedAt: stamp }, { columnId: 'description', name: '자유 설명', dataType: 'text', description: null, displayOrder: 2, isRequired: true, createdAt: stamp, updatedAt: stamp }, { columnId: 'files', name: '관찰 이미지', dataType: 'file', description: null, displayOrder: 3, isRequired: false, createdAt: stamp, updatedAt: stamp }] };
const attachment = { attachmentId: 'file-one', formId: 'board', uploaderUserId: 'owner', fileName: '연구.png', contentType: 'image/png', sizeBytes: 1, createdAt: stamp, contentPath: '/content' };
beforeEach(() => { vi.clearAllMocks(); vi.mocked(apiRequest).mockResolvedValue(form); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('research feedback board', () => {
  it('displays the server name snapshot without substituting an ID', () => {
    expect(feedbackAuthorName({ authorUserName: '홍길동' })).toBe('홍길동');
    expect(feedbackAuthorName({ authorUserName: '<b>연구자</b>' })).toBe('<b>연구자</b>');
    for (const authorUserName of [undefined, null, '', '   ']) {
      expect(feedbackAuthorName({ authorUserName })).toBe('이름 미제공');
    }
  });

  it.each(['user', '', 'unknown'])('denies role %s before any API call', role => {
    render(<QueryClientProvider client={new QueryClient()}><FeedbackBoardPage user={{ userId: 'owner', role }} /></QueryClientProvider>);
    expect(screen.getByRole('alert').textContent).toContain('연구자 전용 게시판');
    expect(apiRequest).not.toHaveBeenCalled();
  });

  it('preserves string metadata and serializes file references without adding a Job', () => {
    const values = { title: '연구 제목', content: '  한글\r\n내용  ', description: '  한글\r\n설명  ', files: '["file-one"]' };
    expect(validateBoardValues(form, values)).toEqual(values);
    expect(() => validateBoardValues(form, { ...values, title: ' ' })).toThrow('제목');
    expect(() => validateBoardValues(form, { ...values, content: ' ' })).toThrow('내용');
    expect(() => validateBoardValues(form, { ...values, description: ' ' })).toThrow('자유 설명');
    expect(() => validateBoardValues({ ...form, columns: form.columns.map(column => column.columnId === 'files' ? { ...column, isRequired: true } : column) }, { ...values, files: '[]' })).toThrow('관찰 이미지');
  });

  it('never substitutes a legacy body for a missing post title', () => {
    const legacy = { ...form, columns: form.columns.filter(column => column.columnId !== 'title') };
    const row = { rowId: 'row', formId: 'board', authorUserId: 'owner', authorUserName: '홍길동', values: { content: '본문' }, status: 'open' as const, createdAt: stamp, updatedAt: stamp };
    expect(boardPostTitle(legacy, row)).toBe('제목 없음');
    expect(boardPostTitle(form, { ...row, values: { ...row.values, title: '직접 입력한 제목' } })).toBe('직접 입력한 제목');
  });

  it('adds missing title, content and optional attachment columns on an explicit post action', async () => {
    const blank = { ...form, columns: [] };
    const withTitle = { ...form, columns: [form.columns[0]] };
    const withContent = { ...form, columns: form.columns.slice(0, 2) };
    const attachmentColumn = { ...form.columns[3], columnId: 'attachment', name: '첨부파일', displayOrder: 2 };
    const ready = { ...form, columns: [form.columns[0], form.columns[1], attachmentColumn] };
    vi.mocked(apiRequest).mockResolvedValueOnce(blank).mockResolvedValueOnce(withTitle).mockResolvedValueOnce(withContent).mockResolvedValueOnce(ready);

    expect(await prepareFeedbackPostForm(form.formId)).toEqual(ready);
    expect(apiRequest).toHaveBeenNthCalledWith(1, '/api/v1/feedback-forms/board');
    expect(apiRequest).toHaveBeenNthCalledWith(2, '/api/v1/feedback-forms/board/columns', { method: 'POST', body: JSON.stringify({ name: '제목', dataType: 'text', isRequired: true, displayOrder: 0 }) });
    expect(apiRequest).toHaveBeenNthCalledWith(3, '/api/v1/feedback-forms/board/columns', { method: 'POST', body: JSON.stringify({ name: '내용', dataType: 'text', isRequired: true, displayOrder: 1 }) });
    expect(apiRequest).toHaveBeenNthCalledWith(4, '/api/v1/feedback-forms/board/columns', { method: 'POST', body: JSON.stringify({ name: '첨부파일', dataType: 'file', isRequired: false, displayOrder: 2 }) });
  });

  it('reuses an existing photo or file field when opening a new issue', async () => {
    vi.mocked(apiRequest).mockResolvedValueOnce(form);
    expect(await prepareFeedbackPostForm(form.formId)).toEqual(form);
    expect(apiRequest).toHaveBeenCalledOnce();
  });

  it.each(['{}', '[1]', '["a","a"]', 'not-json', JSON.stringify(Array.from({ length: 11 }, (_, i) => String(i)))])('rejects malformed file references %s', value => {
    expect(() => parseFeedbackFileIds(value)).toThrow();
  });

  it('creates an arbitrary board with research roles and never seeds fixed columns', async () => {
    const done = vi.fn();
    const { result } = renderHook(() => useFeedbackBoardManager(null, user, done));
    act(() => result.current.setName('서비스 개선 토론'));
    await act(async () => { await result.current.save(); });
    expect(apiRequest).toHaveBeenCalledTimes(1);
    const [path, request] = vi.mocked(apiRequest).mock.calls[0];
    expect(path).toBe('/api/v1/feedback-forms');
    expect(JSON.parse(request!.body as string)).toEqual({ name: '서비스 개선 토론', description: null, allowedRoles: ['ADMIN','KMU_CMSL'] });
    expect(done).toHaveBeenCalledWith('board');
  });

  it('posts values only and keeps text exact after checking the current schema', async () => {
    const saved = vi.fn();
    const { result } = renderHook(() => useFeedbackEditor(form, { kind: 'post' }, saved, vi.fn()));
    act(() => result.current.setValues({ title: '제목', content: '한글\r\n  본문', description: '한글\r\n  원본', files: '["file-one"]' }));
    await act(async () => { await result.current.save(); });
    expect(apiRequest).toHaveBeenLastCalledWith('/api/v1/feedback-forms/board/rows', { method: 'POST', body: JSON.stringify({ values: { title: '제목', content: '한글\r\n  본문', description: '한글\r\n  원본', files: '["file-one"]' } }) });
    expect(saved).toHaveBeenCalledOnce();
  });

  it('creates a selected emergency issue before applying its status through the status endpoint', async () => {
    const saved = vi.fn();
    const row = { rowId: 'new-row', formId: form.formId, authorUserId: 'owner', authorUserName: '홍길동', values: {}, status: 'open' as const, createdAt: stamp, updatedAt: stamp };
    vi.mocked(apiRequest).mockResolvedValueOnce(form).mockResolvedValueOnce(row).mockResolvedValueOnce({ ...row, status: 'emergency_error' });
    const { result } = renderHook(() => useFeedbackEditor(form, { kind: 'post' }, saved, vi.fn()));
    act(() => { result.current.setValues({ title: '긴급 오류', content: '재현 내용', description: '설명', files: '[]' }); result.current.setIsUrgent(true); });
    await act(async () => { await result.current.save(); });

    expect(apiRequest).toHaveBeenNthCalledWith(2, '/api/v1/feedback-forms/board/rows', {
      method: 'POST', body: JSON.stringify({ values: { title: '긴급 오류', content: '재현 내용', description: '설명', files: '[]' } }),
    });
    expect(apiRequest).toHaveBeenNthCalledWith(3, '/api/v1/feedback-forms/board/rows/new-row/status', {
      method: 'PATCH', body: JSON.stringify({ status: 'emergency_error' }),
    });
    expect(saved).toHaveBeenCalledOnce();
  });

  it('retries a failed emergency status update without creating the post again', async () => {
    const row = { rowId: 'new-row', formId: form.formId, authorUserId: 'owner', authorUserName: '홍길동', values: {}, status: 'open' as const, createdAt: stamp, updatedAt: stamp };
    vi.mocked(apiRequest).mockResolvedValueOnce(form).mockResolvedValueOnce(row).mockRejectedValueOnce(new Error('status unavailable')).mockResolvedValueOnce({ ...row, status: 'emergency_error' });
    const saved = vi.fn();
    const { result } = renderHook(() => useFeedbackEditor(form, { kind: 'post' }, saved, vi.fn()));
    act(() => { result.current.setValues({ title: '긴급 오류', content: '재현 내용', description: '설명', files: '[]' }); result.current.setIsUrgent(true); });
    await act(async () => { await result.current.save(); });
    expect(result.current.error).toBeInstanceOf(Error);
    expect(result.current.isPostCreated).toBe(true);
    expect(saved).not.toHaveBeenCalled();

    await act(async () => { await result.current.save(); });
    expect(apiRequest).toHaveBeenCalledTimes(4);
    expect(vi.mocked(apiRequest).mock.calls.filter(([, options]) => options?.method === 'POST')).toHaveLength(1);
    expect(saved).toHaveBeenCalledOnce();
  });

  it('refreshes the created open issue when the editor closes after an emergency status failure', async () => {
    const row = { rowId: 'new-row', formId: form.formId, authorUserId: 'owner', authorUserName: '홍길동', values: {}, status: 'open' as const, createdAt: stamp, updatedAt: stamp };
    vi.mocked(apiRequest).mockResolvedValueOnce(form).mockResolvedValueOnce(row).mockRejectedValueOnce(new Error('status unavailable'));
    const saved = vi.fn();
    const closed = vi.fn();
    const { result } = renderHook(() => useFeedbackEditor(form, { kind: 'post' }, saved, closed));
    act(() => { result.current.setValues({ title: '긴급 오류', content: '재현 내용', description: '설명', files: '[]' }); result.current.setIsUrgent(true); });
    await act(async () => { await result.current.save(); });
    await act(async () => { await result.current.close(); });

    expect(saved).toHaveBeenCalledOnce();
    expect(closed).not.toHaveBeenCalled();
    expect(vi.mocked(apiRequest).mock.calls.filter(([, options]) => options?.method === 'POST')).toHaveLength(1);
  });

  it('does not silently lose an edited draft when the board schema changed', async () => {
    vi.mocked(apiRequest).mockResolvedValue({ ...form, columns: [] });
    const saved = vi.fn();
    const { result } = renderHook(() => useFeedbackEditor(form, { kind: 'post' }, saved, vi.fn()));
    act(() => result.current.setValues({ description: '보존할 초안' }));
    await act(async () => { await result.current.save(); });
    expect(apiRequest).toHaveBeenCalledTimes(1);
    expect(saved).not.toHaveBeenCalled();
    expect(result.current.values.description).toBe('보존할 초안');
    expect(result.current.error).toBeInstanceOf(Error);
  });

  it('blocks overwriting a concurrently changed post', async () => {
    const row = { rowId: 'row', formId: 'board', authorUserId: 'owner', authorUserName: '홍길동', values: { description: '원본' }, status: 'open' as const, createdAt: stamp, updatedAt: stamp };
    vi.mocked(apiRequest).mockResolvedValueOnce(form).mockResolvedValueOnce({ items: [{ ...row, values: { description: '다른 창에서 수정' } }], page: 1, size: 100, total: 1 });
    const { result } = renderHook(() => useFeedbackEditor(form, { kind: 'post', row }, vi.fn(), vi.fn()));
    act(() => result.current.setValues({ description: '새 초안' }));
    await act(async () => { await result.current.save(); });
    expect(vi.mocked(apiRequest).mock.calls.every(([, options]) => !options?.method)).toBe(true);
    expect(result.current.values.description).toBe('새 초안');
  });

  it('posts a board-wide comment with no row/Job identity and attachments', async () => {
    const { result } = renderHook(() => useFeedbackEditor(form, { kind: 'comment' }, vi.fn(), vi.fn()));
    act(() => { result.current.setContent(' 논의 내용 '); result.current.setAttachmentIds(['file-one']); });
    await act(async () => { await result.current.save(); });
    expect(apiRequest).toHaveBeenCalledWith('/api/v1/feedback-forms/board/comments', { method: 'POST', body: JSON.stringify({ content: '논의 내용', attachmentIds: ['file-one'] }) });
  });

  it('uses paginated row queries without the removed jobId filter', async () => {
    await listFeedbackFormRows('board', { page: 2, size: 20, authorUserId: 'owner' });
    expect(apiRequest).toHaveBeenCalledWith('/api/v1/feedback-forms/board/rows?page=2&size=20&authorUserId=owner');
  });

  it('accepts files through 50MiB and rejects empty or larger uploads', () => {
    const sizedFile = (size: number) => {
      const file = new File(['x'], 'research.png');
      Object.defineProperty(file, 'size', { value: size });
      return file;
    };

    expect(() => uploadFeedbackAttachment('board', new File([], 'empty.png'))).toThrow();
    expect(() => uploadFeedbackAttachment('board', sizedFile(FEEDBACK_FILE_MAX_BYTES + 1))).toThrow('50MiB');
    expect(apiRequest).not.toHaveBeenCalled();

    uploadFeedbackAttachment('board', sizedFile(10 * 1024 * 1024 + 1));
    uploadFeedbackAttachment('board', sizedFile(FEEDBACK_FILE_MAX_BYTES));
    expect(apiRequest).toHaveBeenCalledTimes(2);
    expect(apiRequest).toHaveBeenLastCalledWith('/api/v1/feedback-forms/board/files', {
      method: 'POST', body: expect.any(FormData),
    });
  });

  it('cleans up a late upload after leaving the editor', async () => {
    let finish!: (value: unknown) => void;
    vi.mocked(apiRequest).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const { result, unmount } = renderHook(() => useFeedbackAttachmentDraft('board'));
    let request!: Promise<string[]>;
    act(() => { request = result.current.upload([new File(['x'], 'research.png')], 0); });
    unmount();
    await act(async () => { finish(attachment); await request; });
    await waitFor(() => expect(apiRequest).toHaveBeenLastCalledWith('/api/v1/feedback-forms/board/files/file-one', { method: 'DELETE' }));
  });

  it('discards a pending private download when authentication changes', async () => {
    vi.mocked(apiRequest).mockResolvedValue({ ...attachment, contentType: 'application/pdf' });
    let finish!: (value: http.BinaryDownload) => void;
    vi.spyOn(http, 'downloadBinary').mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const save = vi.spyOn(workflowHelpers, 'saveBlobDownload').mockImplementation(() => {});
    const { result } = renderHook(() => useFeedbackAttachment('board', 'file-one'));
    await waitFor(() => expect(result.current.file).not.toBeNull());
    let request!: Promise<void>;
    act(() => { request = result.current.download(); });
    act(() => notifyAuthSessionChanged());
    await act(async () => { finish({ blob: new Blob(['private']), filename: 'research.pdf', contentType: 'application/pdf' }); await request; });
    expect(result.current.file).toBeNull();
    expect(save).not.toHaveBeenCalled();
  });
});
