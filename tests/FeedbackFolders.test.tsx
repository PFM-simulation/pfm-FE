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
const second = { ...form, formId: 'form-two', name: '다른 게시판' };
const firstIssue = { rowId: 'row-one', formId: form.formId, authorUserId: 'owner', authorUserName: '연구자', values: {}, status: 'open' as const, createdAt: stamp, updatedAt: stamp };
const secondIssue = { ...firstIssue, rowId: 'row-two', formId: second.formId, status: 'closed' as const };
const page = <T,>(items: T[], size = 20) => ({ items, page: 1, size, total: items.length });
const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })}>{children}</QueryClientProvider>;

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(apiRequest).mockImplementation(async path => {
    if (path === '/api/v1/feedback-folders?page=1&size=20') return page([folder]);
    if (path === '/api/v1/feedback-folders/folder-one/forms?page=1&size=20') return page([form]);
    if (path === '/api/v1/feedback-forms?page=1&size=100') return page([form, second], 100);
    if (path === '/api/v1/feedback-forms/form-one') return form;
    if (path === '/api/v1/feedback-forms/form-two') return second;
    if (path === '/api/v1/feedback-forms/form-one/rows?page=1&size=100') return page([firstIssue], 100);
    if (path === '/api/v1/feedback-forms/form-two/rows?page=1&size=100') return page([secondIssue], 100);
    throw new Error(`Unexpected ${path}`);
  });
});
afterEach(() => cleanup());

describe('flat feedback board', () => {
  it('keeps the existing folder adapter contract for other clients', async () => {
    expect(await listFeedbackFolders({ page: 1, size: 20 })).toEqual(page([folder]));
    expect(await listFeedbackFolderForms(folder.folderId, { page: 1, size: 20 })).toEqual(page([form]));
    vi.mocked(apiRequest).mockResolvedValueOnce({ ...form, formId: 'form-three' });
    await createFeedbackFolderForm(folder.folderId, { name: '세 번째 게시판' });
    expect(apiRequest).toHaveBeenCalledWith('/api/v1/feedback-folders/folder-one/forms', { method: 'POST', body: JSON.stringify({ name: '세 번째 게시판' }) });
  });

  it('shows issues from every accessible form in one list without folder requests', async () => {
    const { result } = renderHook(() => useFeedbackBoard({ userId: 'owner', role: 'kmu_cmsl' }), { wrapper });
    await waitFor(() => expect(result.current.total).toBe(1));
    expect(result.current.visibleIssues.map(issue => issue.row.formId)).toEqual(['form-one']);
    expect(result.current.openCount).toBe(1);
    expect(result.current.closedCount).toBe(1);
    expect(vi.mocked(apiRequest).mock.calls.some(([path]) => String(path).includes('/feedback-folders'))).toBe(false);
  });

  it('shows closed issues in the closed view', async () => {
    const { result } = renderHook(() => useFeedbackBoard({ userId: 'owner', role: 'kmu_cmsl' }, 'closed'), { wrapper });
    await waitFor(() => expect(result.current.total).toBe(1));
    expect(result.current.visibleIssues.map(issue => issue.row.rowId)).toEqual(['row-two']);
  });

  it('places emergency issues before newer open issues across forms and includes them in Open', async () => {
    const urgentIssue = { ...firstIssue, rowId: 'row-urgent', formId: second.formId, status: 'emergency_error' as const, createdAt: '2026-09-01T00:00:00+09:00' };
    vi.mocked(apiRequest).mockImplementation(async path => {
      if (path === '/api/v1/feedback-forms?page=1&size=100') return page([form, second], 100);
      if (path === '/api/v1/feedback-forms/form-one/rows?page=1&size=100') return page([firstIssue], 100);
      if (path === '/api/v1/feedback-forms/form-two/rows?page=1&size=100') return page([secondIssue, urgentIssue], 100);
      throw new Error(`Unexpected ${path}`);
    });
    const { result } = renderHook(() => useFeedbackBoard({ userId: 'owner', role: 'kmu_cmsl' }), { wrapper });
    await waitFor(() => expect(result.current.total).toBe(2));
    expect(result.current.visibleIssues.map(issue => issue.row.rowId)).toEqual(['row-urgent', 'row-one']);
    expect(result.current.openCount).toBe(2);
    expect(result.current.closedCount).toBe(1);
  });

  it('does not show stale board content after the global list loses access', async () => {
    let denied = false;
    vi.mocked(apiRequest).mockImplementation(async path => {
      if (path === '/api/v1/feedback-forms?page=1&size=100') {
        if (denied) throw new Error('FORBIDDEN');
        return page([form], 100);
      }
      if (path === '/api/v1/feedback-forms/form-one') return form;
      if (path === '/api/v1/feedback-forms/form-one/rows?page=1&size=100') return page([firstIssue], 100);
      throw new Error(`Unexpected ${path}`);
    });
    const { result } = renderHook(() => useFeedbackBoard({ userId: 'owner', role: 'kmu_cmsl' }), { wrapper });
    await waitFor(() => expect(result.current.total).toBe(1));
    denied = true;
    await act(async () => { await result.current.boards.refetch(); });
    await waitFor(() => expect(result.current.boards.isError || result.current.boards.isRefetchError).toBe(true));
    expect(result.current.visibleIssues).toEqual([]);
  });
});
