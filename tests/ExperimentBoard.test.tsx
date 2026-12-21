import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { apiRequest } from '@/lib/apiClient';
import { ExperimentBoardPage } from '@/components/pages/experiment-board/ExperimentBoardPage';
import { ExperimentBoardDialog } from '@/components/pages/experiment-board/ExperimentBoardDialog';
import { FeedbackBoardPage } from '@/components/pages/simulation/feedback/FeedbackBoardPage';
import { useFeedbackBoard } from '@/components/pages/simulation/feedback/useFeedbackBoard';
import { listAllFeedbackForms, type FeedbackForm } from '@/lib/api/feedbackForms';
import { readFileSync } from 'node:fs';

vi.mock('@/lib/apiClient', async original => ({ ...await original<typeof import('@/lib/apiClient')>(), apiRequest: vi.fn() }));
vi.mock('next/link', () => ({ default: ({ children, ...props }: React.ComponentProps<'a'>) => <a {...props}>{children}</a> }));
const stamp = '2026-11-30T00:00:00Z';
const user = { userId: 'member', role: 'user' };
const form: FeedbackForm = { boardKind: 'experiment', formId: 'experiment', folderId: 'experiment-folder',
  name: '실험 게시판', description: null, allowedRoles: ['USER', 'ADMIN', 'KMU_CMSL'], createdBy: 'member', updatedBy: 'member', createdAt: stamp, updatedAt: stamp,
  columns: [{ columnId: 'title', name: '제목', dataType: 'text', isRequired: true, displayOrder: 0 },
    { columnId: 'content', name: '내용', dataType: 'text', isRequired: true, displayOrder: 1 },
    { columnId: 'files', name: '첨부파일', dataType: 'file', isRequired: false, displayOrder: 2 }]
      .map(column => ({ ...column, dataType: column.dataType as 'text' | 'file', description: null, createdAt: stamp, updatedAt: stamp })) };
let exists = true;
const page = (items: unknown[]) => ({ items, page: 1, size: 100, total: items.length });
function Wrapper({ children }: { children: React.ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
beforeEach(() => {
  exists = true;
  vi.mocked(apiRequest).mockImplementation(async (path, options) => {
    if (path === '/api/v1/feedback-forms' && options?.method === 'POST') { exists = true; return form; }
    if (path === '/api/v1/feedback-forms/experiment') return form;
    if (path.startsWith('/api/v1/feedback-forms?')) return page(path.includes('boardKind=experiment') && exists ? [form] : []);
    if (path.includes('/rows')) return page([]);
    throw new Error('Unexpected request: ' + path);
  });
});
afterEach(() => { cleanup(); vi.resetAllMocks(); });

it('lets ordinary signed-in users open the independent experiment board while feedback remains restricted', async () => {
  const view = render(<Wrapper><ExperimentBoardPage user={user} /></Wrapper>);
  await screen.findByRole('button', { name: '새 실험' });
  expect(screen.getByRole('heading', { name: '실험 게시판' })).toBeTruthy();
  expect(vi.mocked(apiRequest).mock.calls[0][0]).toContain('boardKind=experiment');
  view.unmount();
  vi.mocked(apiRequest).mockClear();
  render(<Wrapper><FeedbackBoardPage user={user} /></Wrapper>);
  expect(screen.getByRole('alert').textContent).toContain('연구자 전용');
  expect(apiRequest).not.toHaveBeenCalled();
});

it('keeps the issue label on the research feedback board', async () => {
  render(<Wrapper><FeedbackBoardPage user={{ ...user, role: 'admin' }} /></Wrapper>);
  await screen.findByRole('button', { name: '새 이슈' });
  expect(screen.queryByRole('button', { name: '새 실험' })).toBeNull();
});

it('prepares a manual post with public roles and server fields without NAS or simulation requests', async () => {
  exists = false;
  const hook = renderHook(() => useFeedbackBoard(user, 'open', 'experiment'), { wrapper: Wrapper });
  await waitFor(() => expect(hook.result.current.boards.isSuccess).toBe(true));
  let prepared: FeedbackForm | null = null;
  await act(async () => { prepared = await hook.result.current.preparePostForm(); });
  expect(prepared).toEqual(form);
  const creation = vi.mocked(apiRequest).mock.calls.find(([path, options]) => path === '/api/v1/feedback-forms' && options?.method === 'POST')!;
  expect(JSON.parse(creation[1]!.body as string)).toEqual({ boardKind: 'experiment', name: '실험 게시판',
    description: '실험 기록과 의견을 공유합니다.', allowedRoles: ['USER', 'ADMIN', 'KMU_CMSL'] });
  expect(vi.mocked(apiRequest).mock.calls.every(([path]) => path.startsWith('/api/v1/feedback-forms'))).toBe(true);
  expect(vi.mocked(apiRequest).mock.calls.some(([path]) => path.includes('/columns'))).toBe(false);
});

it('shares a query cache without mixing feedback and experiment lists', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const both = renderHook(() => ({ feedback: useFeedbackBoard({ ...user, role: 'admin' }),
    experiment: useFeedbackBoard({ ...user, role: 'admin' }, 'open', 'experiment') }), { wrapper });
  await waitFor(() => expect(both.result.current.experiment.boards.isSuccess && both.result.current.feedback.boards.isSuccess).toBe(true));
  expect(both.result.current.experiment.boards.data).toEqual([form]);
  expect(both.result.current.feedback.boards.data).toEqual([]);
});

it('opens the experiment editor inside the modal without changing location or workspace text', async () => {
  const url = window.location.href;
  render(<Wrapper><input aria-label="시뮬레이션 메모" defaultValue="유지할 입력" /><ExperimentBoardDialog user={user} open onOpenChange={vi.fn()} /></Wrapper>);
  fireEvent.click(await screen.findByRole('button', { name: '새 실험' }));
  await screen.findByRole('dialog', { name: '새 실험' });
  expect(screen.getByLabelText(/제목/)).toBeTruthy();
  expect(screen.getByLabelText(/내용/)).toBeTruthy();
  expect(screen.getByLabelText('시뮬레이션 메모')).toHaveProperty('value', '유지할 입력');
  expect(window.location.href).toBe(url);
});

it('removes the automatic result save entry while retaining the separate personal workspace save', () => {
  const viewer = readFileSync('components/simulation/viewer/VtkResultViewer.tsx', 'utf8');
  expect(viewer).not.toContain('ExperimentSaveAction');
  expect(viewer).not.toContain('experimentPresentationRef');
  expect(viewer).toContain('aria-label="작업 저장"');
});


it('does not show legacy feedback data when an older API ignores the experiment query', async () => {
  vi.mocked(apiRequest).mockResolvedValue(page([{ ...form, boardKind: undefined }]));
  expect(await listAllFeedbackForms('experiment')).toEqual([]);
  expect(await listAllFeedbackForms()).toEqual([{ ...form, boardKind: undefined }]);
});


it('shows legacy closed experiments in the same list and removes resolution controls from list, detail and edit', async () => {
  const row = { rowId: 'closed-post', formId: form.formId, authorUserId: user.userId, authorUserName: '연구자',
    values: { title: '완료 처리했던 실험', content: '기존 실험 기록' }, status: 'closed', createdAt: stamp, updatedAt: stamp };
  vi.mocked(apiRequest).mockImplementation(async path => {
    if (path.endsWith('/mentions')) return [];
    if (path.includes('/comments')) return page([]);
    if (path.includes('/rows')) return page([row]);
    if (path === '/api/v1/feedback-forms/experiment') return form;
    if (path.startsWith('/api/v1/feedback-forms?')) return page([form]);
    throw new Error('Unexpected request: ' + path);
  });
  render(<Wrapper><FeedbackBoardPage user={user} boardKind="experiment" navigationMode="local" /></Wrapper>);
  const post = await screen.findByRole('button', { name: '완료 처리했던 실험' });
  expect(screen.queryByRole('button', { name: /Open|Closed|이슈/ })).toBeNull();
  expect(screen.getByRole('navigation', { name: '실험 페이지' })).toBeTruthy();
  fireEvent.click(post);
  await screen.findByRole('button', { name: '실험 수정' });
  expect(screen.getByRole('button', { name: '실험 삭제' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: /해결|다시 열기|이슈/ })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: '실험 수정' }));
  expect(await screen.findByRole('dialog', { name: '실험 수정' })).toBeTruthy();
  expect(vi.mocked(apiRequest).mock.calls.some(([, options]) => options?.method === 'PATCH')).toBe(false);
});

it('does not send experiment status changes even if a caller invokes the legacy action', async () => {
  const hook = renderHook(() => useFeedbackBoard(user, 'open', 'experiment'), { wrapper: Wrapper });
  await waitFor(() => expect(hook.result.current.boards.isSuccess).toBe(true));
  await expect(hook.result.current.setStatus(form.formId, 'post', 'closed')).resolves.toBe(false);
  expect(vi.mocked(apiRequest).mock.calls.some(([, options]) => options?.method === 'PATCH')).toBe(false);
});
