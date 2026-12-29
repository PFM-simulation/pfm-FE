import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { apiRequest } from '@/lib/apiClient';
import type { FeedbackForm, FeedbackFormRow } from '@/lib/api/feedbackForms';
import { ExperimentBoardDialog } from '@/components/pages/experiment-board/ExperimentBoardDialog';
import { experimentFolderBody, experimentFolders } from '@/components/pages/simulation/feedback/experimentFolders';

vi.mock('@/lib/apiClient', async original => ({ ...await original<typeof import('@/lib/apiClient')>(), apiRequest: vi.fn() }));

const stamp = '2026-12-15T00:00:00Z';
const columns = ['제목', '내용', '첨부파일', 'Input 파일', 'CSV 파일', '디렉터리 경로', '웹사이트 주소', '논문 PDF', '품질 평가 보고서', '코드 버전'];
const board: FeedbackForm = {
  formId: 'legacy', folderId: 'legacy-folder', name: '실험 게시판', boardKind: 'experiment',
  allowedRoles: ['USER', 'ADMIN', 'KMU_CMSL'], description: '실험 기록과 의견을 공유합니다.',
  createdAt: stamp, updatedAt: stamp, createdBy: 'member', updatedBy: 'member',
  columns: columns.map((name, i) => ({ name, dataType: [2, 3, 4, 7, 8].includes(i) ? 'file' : 'text',
    columnId: String(i), description: null, isRequired: i < 2, displayOrder: i, createdAt: stamp, updatedAt: stamp })),
};
let forms: FeedbackForm[];
let rows: FeedbackFormRow[];
function row(formId: string, title: string): FeedbackFormRow {
  return { formId, rowId: title, values: { 0: title, 1: '실험 자료' }, authorUserId: 'member', authorUserName: '연구자',
    status: 'open', createdAt: stamp, updatedAt: stamp };
}

function renderBoard(role = 'user') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>
    <ExperimentBoardDialog user={{ userId: 'member', role }} open onOpenChange={vi.fn()} />
  </QueryClientProvider>);
}

beforeEach(() => {
  forms = [board, ...Array.from({ length: 46 }, (_, i) => ({ ...board, ...experimentFolderBody([], null, '조성 ' + (i + 1)), formId: 'f' + (i + 1) }))];
  rows = [row('legacy', '기존 실험'), ...Array.from({ length: 150 }, (_, i) => row('f' + (i % 46 + 1), '실험 ' + (i + 1)))];
  vi.mocked(apiRequest).mockImplementation(async (path, options) => {
    const url = new URL(path, 'http://localhost');
    const [id, resource, file] = url.pathname.split('/').slice(4);
    const list = (items: unknown[]) => ({ items, total: items.length, page: 1, size: 100 });
    if (resource === 'files') return { attachmentId: file || 'attachment', formId: id, contentType: 'text/csv', fileName: '결과.csv', sizeBytes: 3 };
    if (options?.method === 'DELETE' && id && !resource) {
      forms = forms.filter(form => form.formId !== id);
      return { formId: id, deleted: true };
    }
    if (options?.method === 'POST') {
      const body = JSON.parse(options.body as string);
      if (!id) {
        const created = { ...board, ...body, formId: 'new-' + forms.length };
        forms.push(created);
        return created;
      }
      const created = { ...row(id, body.values[0]), ...body };
      rows.push(created);
      return created;
    }
    if (!id) return list(forms.slice());
    if (!resource) return forms.find(form => form.formId === id);
    if (resource === 'rows' && !file) return list(rows.filter(item => item.formId === id));
    return list([]);
  });
});
afterEach(() => { cleanup(); vi.resetAllMocks(); });

function folderDeletes() {
  return vi.mocked(apiRequest).mock.calls.filter(([, options]) => options?.method === 'DELETE').map(([url]) => url);
}

it('keeps folder deletion out of the ordinary creator’s list and folder toolbar', async () => {
  renderBoard();
  await screen.findByText('조성 1');
  expect(screen.queryByRole('button', { name: /폴더 삭제/ })).toBeNull();
  fireEvent.click(screen.getByText('조성 1'));
  await screen.findByText('실험 1');
  expect(screen.queryByRole('button', { name: /폴더 삭제/ })).toBeNull();
});

it('allows a manager to cancel then delete only the chosen empty folder in the list', async () => {
  rows = rows.filter(item => item.formId !== 'f1');
  renderBoard('admin');
  await screen.findByText('기존 실험');
  expect(screen.queryByRole('button', { name: '폴더 삭제' })).toBeNull();
  const trigger = screen.getByRole('button', { name: '조성 1 폴더 삭제' });
  fireEvent.click(trigger);
  expect(screen.getByRole('dialog', { name: '실험 폴더 삭제' }).textContent).toContain('조성 1');
  fireEvent.click(screen.getByText('취소'));
  expect(folderDeletes()).toEqual([]);
  fireEvent.click(trigger);
  fireEvent.click(screen.getByText('삭제'));
  await waitFor(() => expect(screen.queryByText('조성 1')).toBeNull());
  expect(folderDeletes()).toEqual(['/api/v1/feedback-forms/f1']);
  expect(screen.getByText('조성 2')).toBeTruthy();
  expect(screen.getByText('기존 실험')).toBeTruthy();
});

it('protects a parent, returns to it after deleting the current child and leaves the posts intact', async () => {
  forms.push({ ...board, ...experimentFolderBody(forms, 'f1', '빈 자식'), formId: 'child' });
  renderBoard('kmu_cmsl');
  fireEvent.click(await screen.findByText('조성 1'));
  await screen.findByText('실험 1');
  fireEvent.click(screen.getByText('폴더 삭제'));
  await screen.findByText(/하위 폴더가 있어 삭제할 수 없습니다/);
  expect(screen.queryByText('삭제')).toBeNull();
  fireEvent.click(screen.getByText('닫기'));
  fireEvent.click(screen.getByText('빈 자식'));
  fireEvent.click(screen.getByText('폴더 삭제'));
  fireEvent.click(screen.getByText('삭제'));
  await screen.findByText('실험 1');
  expect(screen.queryByText('빈 자식')).toBeNull();
  fireEvent.click(screen.getByText('폴더 삭제'));
  await screen.findByText(/실험 글이 있어 삭제할 수 없습니다/);
  expect(folderDeletes()).toEqual(['/api/v1/feedback-forms/child']);
  expect(rows).toHaveLength(151);
});

it('checks unloaded posts and a child created after opening the confirmation', async () => {
  renderBoard('admin');
  fireEvent.click(await screen.findByRole('button', { name: '조성 2 폴더 삭제' }));
  fireEvent.click(screen.getByText('삭제'));
  await screen.findByText('실험 글이 있어 삭제할 수 없습니다.');
  forms.push({ ...board, ...experimentFolderBody(forms, 'f2', '새 하위 폴더'), formId: 'child' });
  fireEvent.click(screen.getByText('삭제'));
  await screen.findByText('하위 폴더가 있어 삭제할 수 없습니다.');
  expect(folderDeletes()).toEqual([]);
});

it('keeps the folder visible when the server rejects deletion or does not confirm it', async () => {
  rows = [];
  renderBoard('admin');
  fireEvent.click(await screen.findByRole('button', { name: '조성 1 폴더 삭제' }));
  const api = vi.mocked(apiRequest);
  const original = api.getMockImplementation()!;
  api.mockImplementation(async (path, options) => {
    if (options?.method !== 'DELETE') return original(path, options);
    if (folderDeletes().length === 1) throw new Error('실험 글이나 하위 폴더가 있어 삭제할 수 없습니다.');
    return { formId: 'f1', deleted: false };
  });
  fireEvent.click(screen.getByText('삭제'));
  await screen.findByText('실험 글이나 하위 폴더가 있어 삭제할 수 없습니다.');
  fireEvent.click(screen.getByText('삭제'));
  await screen.findByText(/폴더 삭제를 확인할 수 없습니다/);
  fireEvent.click(screen.getByText('취소'));
  expect(screen.getByText('조성 1')).toBeTruthy();
});

it('loads just the current folder among 46 compositions and 150 experiments, keeping legacy posts at home', async () => {
  renderBoard();
  await screen.findByText('기존 실험');
  expect(screen.queryByText('실험 1')).toBeNull();
  expect(vi.mocked(apiRequest).mock.calls.filter(([path]) => path.includes('/rows'))).toHaveLength(1);
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: '조성 46' } });
  expect(screen.queryByText('조성 1')).toBeNull();
  fireEvent.click(screen.getByText('조성 46'));
  fireEvent.click(await screen.findByText('실험 46'));
  expect(screen.getAllByRole('tab').map(tab => tab.textContent)).toEqual(['첨부파일', 'Input', 'CSV', '경로·링크', '논문', '품질 평가', '버전 정보']);
  fireEvent.click(screen.getByRole('button', { name: '목록으로' }));
  await screen.findByText('실험 92');
  fireEvent.click(screen.getByRole('button', { name: '상위 폴더' }));
  await screen.findByText('기존 실험');
});

it('creates shared nested folders, scopes files and the standard editable post to the child and restores the hierarchy', async () => {
  const view = renderBoard();
  fireEvent.click(await screen.findByText('조성 1'));
  fireEvent.click(screen.getByText('새 폴더'));
  fireEvent.change(screen.getByLabelText('폴더 이름'), { target: { value: '  열처리 A  ' } });
  fireEvent.click(screen.getByText('폴더 만들기'));
  await screen.findByText('열처리 A');
  expect(forms.at(-1)).toMatchObject({ name: '열처리 A', boardKind: 'experiment', allowedRoles: ['USER', 'ADMIN', 'KMU_CMSL'] });
  fireEvent.click(screen.getByText('파일 올리기'));
  const editor = within(await screen.findByRole('dialog', { name: '파일 올리기' }));
  fireEvent.change(editor.getByRole('combobox', { name: '저장할 항목' }), { target: { value: '4' } });
  const upload = editor.getByLabelText('파일 선택');
  const file = new File(['123'], '결과.csv', { type: 'text/csv' });
  fireEvent.change(upload, { target: { files: Array(11).fill(file) } });
  await editor.findByText(/11개는 전송하지 않았습니다/);
  expect(vi.mocked(apiRequest).mock.calls.some(([path]) => path.endsWith('/files'))).toBe(false);
  fireEvent.change(upload, { target: { files: [file] } });
  await waitFor(() => expect(editor.getByLabelText(/제목/)).toHaveProperty('value', '결과.csv'));
  fireEvent.change(editor.getByLabelText(/제목/), { target: { value: '냉각 결과' } });
  fireEvent.change(editor.getByLabelText(/내용/), { target: { value: '냉각 실험' } });
  fireEvent.change(editor.getByLabelText('코드 버전', { exact: false, selector: 'textarea' }), { target: { value: 'Solver commit: ' + 'c'.repeat(40) } });
  fireEvent.click(editor.getByRole('button', { name: '등록' }));
  await screen.findByText('냉각 결과');
  expect(rows.at(-1)).toMatchObject({ formId: 'new-47', values: { 0: '냉각 결과', 1: '냉각 실험', 4: '["attachment"]', 9: 'Solver commit: ' + 'c'.repeat(40) } });
  expect(vi.mocked(apiRequest).mock.calls.some(([path]) => path.endsWith('/new-47/files'))).toBe(true);
  view.unmount();
  renderBoard();
  fireEvent.click(await screen.findByText('조성 1'));
  fireEvent.click(await screen.findByText('열처리 A'));
  await screen.findByText('냉각 결과');
  fireEvent.click(screen.getByRole('button', { name: '상위 폴더' }));
  await screen.findByText('실험 1');
  expect(screen.queryByText('냉각 결과')).toBeNull();
});

it('rejects duplicate siblings, allows repeated names elsewhere and recovers missing parents', () => {
  expect(() => experimentFolderBody(forms, null, ' 조성 1 ')).toThrow(/같은 이름/);
  expect(() => experimentFolderBody(forms, 'f1', '조성 1')).not.toThrow();
  const orphan = { ...board, ...experimentFolderBody(forms, 'f2', '시험'), formId: 'orphan' };
  expect(experimentFolders([orphan]).children(null)).toEqual([orphan]);
});

it('rejects empty files, suggests the directory name and removes only the cancelled draft upload', async () => {
  renderBoard();
  fireEvent.click(await screen.findByText('조성 3'));
  fireEvent.click(screen.getByText('파일 올리기'));
  const editor = within(await screen.findByRole('dialog', { name: '파일 올리기' }));
  const picker = editor.getByLabelText('파일 선택');
  fireEvent.change(picker, { target: { files: [new File([], 'empty.txt')] } });
  await editor.findByText(/empty.txt 파일의 크기/);
  expect(vi.mocked(apiRequest).mock.calls.some(([path]) => path.endsWith('/files'))).toBe(false);
  const file = new File(['123'], '결과.csv');
  Object.defineProperty(file, 'webkitRelativePath', { value: '고온 실험/결과.csv' });
  fireEvent.drop(editor.getByText(/파일을 끌어/), { dataTransfer: { files: [file] } });
  await waitFor(() => expect(editor.getByLabelText(/제목/)).toHaveProperty('value', '고온 실험'));
  fireEvent.click(editor.getByRole('button', { name: '취소' }));
  await waitFor(() => expect(vi.mocked(apiRequest).mock.calls.some(([path, init]) =>
    path.endsWith('/f3/files/attachment') && init?.method === 'DELETE')).toBe(true));
  expect(rows).toHaveLength(151);
});
