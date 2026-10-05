import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiRequest } from '@/lib/apiClient';
import { useFeedbackBoard } from '@/components/pages/simulation/feedback/useFeedbackBoard';
import { createFeedbackFolderForm, listFeedbackFolderForms, listFeedbackFolders } from '@/lib/api/feedbackFolders';

vi.mock('@/lib/apiClient', async original => ({ ...await original<typeof import('@/lib/apiClient')>(), apiRequest: vi.fn() }));

const stamp = '2026-10-05T00:00:00+09:00';
const folder = { folderId: 'folder-one', name: '연구 폴더', createdBy: 'owner', updatedBy: 'owner', createdAt: stamp, updatedAt: stamp };
const form = { formId: 'form-one', folderId: folder.folderId, name: '기존 게시판', description: null, allowedRoles: ['ADMIN', 'KMU_CMSL'], createdBy: 'owner', updatedBy: 'owner', columns: [], createdAt: stamp, updatedAt: stamp };
const page = <T,>(items: T[], size = 20) => ({ items, page: 1, size, total: items.length });
const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })}>{children}</QueryClientProvider>;

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(apiRequest).mockImplementation(async path => {
    if (path === '/api/v1/feedback-folders?page=1&size=20') return page([folder]);
    if (path === '/api/v1/feedback-folders/folder-one') return folder;
    if (path === '/api/v1/feedback-folders/folder-one/forms?page=1&size=20') return page([form]);
    if (path === '/api/v1/feedback-forms/form-one') return form;
    if (path === '/api/v1/feedback-forms/form-one/rows?page=1&size=20') return page([]);
    throw new Error(`Unexpected ${path}`);
  });
});
afterEach(() => cleanup());

describe('feedback folders', () => {
  it('uses folder-scoped forms and preserves form identity', async () => {
    expect(await listFeedbackFolders({ page: 1, size: 20 })).toEqual(page([folder]));
    expect(await listFeedbackFolderForms(folder.folderId, { page: 1, size: 20 })).toEqual(page([form]));
    vi.mocked(apiRequest).mockResolvedValueOnce({ ...form, formId: 'form-two' });
    await createFeedbackFolderForm(folder.folderId, { name: '두 번째 게시판' });
    expect(apiRequest).toHaveBeenCalledWith('/api/v1/feedback-folders/folder-one/forms', { method: 'POST', body: JSON.stringify({ name: '두 번째 게시판' }) });
  });

  it('opens a folder before loading its boards and keeps posts scoped to the selected board', async () => {
    const { result } = renderHook(() => useFeedbackBoard({ userId: 'owner', role: 'kmu_cmsl' }), { wrapper });
    await waitFor(() => expect(result.current.folders.data?.items).toEqual([folder]));
    expect(vi.mocked(apiRequest).mock.calls.some(([path]) => String(path).includes('/forms?'))).toBe(false);
    act(() => result.current.selectFolder(folder.folderId));
    await waitFor(() => expect(result.current.boards.data?.items).toEqual([form]));
    act(() => result.current.selectBoard(form.formId));
    await waitFor(() => expect(result.current.posts.data?.total).toBe(0));
    act(() => result.current.selectFolder(null));
    expect(result.current.formId).toBeNull();
  });

  it('hides a selected board when its folder becomes inaccessible', async () => {
    let folderDenied = false;
    vi.mocked(apiRequest).mockImplementation(async path => {
      if (path === '/api/v1/feedback-folders?page=1&size=20') return page([folder]);
      if (path === '/api/v1/feedback-folders/folder-one') {
        if (folderDenied) throw new Error('NOT_FOUND');
        return folder;
      }
      if (path === '/api/v1/feedback-folders/folder-one/forms?page=1&size=20') return page([form]);
      if (path === '/api/v1/feedback-forms/form-one') return form;
      if (path === '/api/v1/feedback-forms/form-one/rows?page=1&size=20') return page([]);
      throw new Error(`Unexpected ${path}`);
    });
    const { result } = renderHook(() => useFeedbackBoard({ userId: 'owner', role: 'kmu_cmsl' }), { wrapper });
    act(() => result.current.selectFolder(folder.folderId));
    await waitFor(() => expect(result.current.boards.data?.items).toEqual([form]));
    act(() => result.current.selectBoard(form.formId));
    await waitFor(() => expect(result.current.form?.formId).toBe(form.formId));
    folderDenied = true;
    await act(async () => { await result.current.folderDetail.refetch(); });
    await waitFor(() => expect(result.current.folderDetail.isRefetchError).toBe(true));
    expect(result.current.form).toBeNull();
  });

  it('sends folder changes through the dedicated adapter and keeps failed delete visible', async () => {
    vi.mocked(apiRequest).mockImplementation(async (path, options) => {
      if (path === '/api/v1/feedback-folders?page=1&size=20') return page([folder]);
      if (path === '/api/v1/feedback-folders/folder-one' && options?.method === 'PATCH') return { ...folder, name: '새 이름' };
      if (path === '/api/v1/feedback-folders/folder-one' && options?.method === 'DELETE') throw new Error('FOLDER_NOT_EMPTY');
      if (path === '/api/v1/feedback-folders/folder-one') return folder;
      if (path === '/api/v1/feedback-folders/folder-one/forms?page=1&size=20') return page([form]);
      throw new Error(`Unexpected ${path}`);
    });
    const { result } = renderHook(() => useFeedbackBoard({ userId: 'owner', role: 'kmu_cmsl' }), { wrapper });
    act(() => result.current.selectFolder(folder.folderId));
    await waitFor(() => expect(result.current.boards.data?.total).toBe(1));
    await act(async () => { expect(await result.current.saveFolder('  새 이름  ', folder.folderId)).toBe(true); });
    expect(apiRequest).toHaveBeenCalledWith('/api/v1/feedback-folders/folder-one', { method: 'PATCH', body: JSON.stringify({ name: '새 이름' }) });
    await act(async () => { expect(await result.current.deleteFolder()).toBe(false); });
    expect(result.current.folderId).toBe(folder.folderId);
    expect(result.current.error).toBeInstanceOf(Error);
  });
});
