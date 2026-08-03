import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { FeedbackSheetPage } from './FeedbackSheetPage';

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  listFeedbackForms: vi.fn(),
  getFeedbackForm: vi.fn(),
  listFeedbackFormRows: vi.fn(),
  createFeedbackForm: vi.fn(),
  updateFeedbackForm: vi.fn(),
  deleteFeedbackForm: vi.fn(),
  createFeedbackFormColumn: vi.fn(),
  createFeedbackFormRow: vi.fn(),
  updateFeedbackFormRow: vi.fn(),
  deleteFeedbackFormRow: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mocks.push }),
}));

vi.mock('@/lib/api/feedbackForms', () => ({
  FEEDBACK_FORM_PAGE_SIZE: 20,
  FEEDBACK_FORM_ROW_PAGE_SIZE: 50,
  canUseFeedbackFeature: (role: string) => role === 'admin' || role === 'kmu_cmsl',
  createFeedbackForm: mocks.createFeedbackForm,
  createFeedbackFormColumn: mocks.createFeedbackFormColumn,
  createFeedbackFormRow: mocks.createFeedbackFormRow,
  deleteFeedbackForm: mocks.deleteFeedbackForm,
  deleteFeedbackFormRow: mocks.deleteFeedbackFormRow,
  getFeedbackForm: mocks.getFeedbackForm,
  listFeedbackFormRows: mocks.listFeedbackFormRows,
  listFeedbackForms: mocks.listFeedbackForms,
  // 페이지는 전 페이지 순회 헬퍼를 사용한다. 테스트는 단일 페이지 mock 으로 충분하므로
  // 페이지네이션 mock 에 위임해 items 만 평탄화한다.
  listAllFeedbackForms: async () => {
    const response = await mocks.listFeedbackForms({ page: 1, size: 100 });
    return response.items;
  },
  listAllFeedbackFormRows: async (formId: string, params: Record<string, unknown> = {}) => {
    const response = await mocks.listFeedbackFormRows(formId, { ...params, page: 1, size: 100 });
    return response.items;
  },
  updateFeedbackForm: mocks.updateFeedbackForm,
  updateFeedbackFormRow: mocks.updateFeedbackFormRow,
}));

const column = {
  columnId: 'comment',
  name: '합금',
  dataType: 'text' as const,
  description: null,
  isRequired: true,
  displayOrder: 10,
  createdAt: '2026-07-16T00:00:00.000Z',
  updatedAt: '2026-07-16T00:00:00.000Z',
};

const columns = [
  column,
  ...[
    ['composition', '조성', 20],
    ['purpose', '테스트 목적', 30],
    ['bug-report', '버그 리포트', 40],
    ['failure-cause', '실패 예상 원인', 50],
  ].map(([columnId, name, displayOrder]) => ({
    ...column,
    columnId: columnId as string,
    name: name as string,
    displayOrder: displayOrder as number,
    isRequired: false,
  })),
];

const firstForm = {
  formId: 'form-1',
  name: 'First sheet',
  description: 'Primary feedback',
  createdBy: 'admin-1',
  updatedBy: 'admin-1',
  columns,
  createdAt: '2026-07-16T00:00:00.000Z',
  updatedAt: '2026-07-16T00:00:00.000Z',
};

const secondForm = {
  ...firstForm,
  formId: 'form-2',
  name: 'Second sheet',
  description: 'Secondary feedback',
};

const rows = [
  {
    rowId: 'row-1',
    formId: 'form-1',
    authorUserId: 'admin-1',
    jobId: 'job-1',
    values: { comment: 'First value' },
    createdAt: '2026-07-16T00:00:00.000Z',
    updatedAt: '2026-07-16T00:00:00.000Z',
  },
  {
    rowId: 'row-2',
    formId: 'form-1',
    authorUserId: 'admin-1',
    jobId: 'job-1',
    values: { comment: 'Second value' },
    createdAt: '2026-07-16T00:00:00.000Z',
    updatedAt: '2026-07-16T00:00:00.000Z',
  },
];

const allValues = (comment: string) => ({
  comment,
  composition: '',
  purpose: '',
  'bug-report': '',
  'failure-cause': '',
});

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}

describe('FeedbackSheetPage unsaved row protection', () => {
  beforeEach(() => {
    Object.values(mocks).forEach((mock) => mock.mockReset());
    mocks.listFeedbackForms.mockResolvedValue({ items: [firstForm, secondForm], page: 1, size: 20, total: 2 });
    mocks.getFeedbackForm.mockImplementation(async (formId: string) => formId === 'form-2' ? secondForm : firstForm);
    mocks.listFeedbackFormRows.mockImplementation(async (formId: string) => ({
      items: formId === 'form-2' ? [] : rows,
      page: 1,
      size: 50,
      total: formId === 'form-2' ? 0 : rows.length,
    }));
    mocks.updateFeedbackFormRow.mockImplementation(async (_formId: string, rowId: string, body: { values: Record<string, string> }) => ({
      ...rows.find(row => row.rowId === rowId),
      values: body.values,
      updatedAt: '2026-07-16T01:00:00.000Z',
    }));
  });

  it('creates the five fixed feedback columns when a sheet is missing them', async () => {
    const emptyForm = { ...firstForm, columns: [] };
    const createdColumns: typeof columns = [];
    mocks.listFeedbackForms.mockResolvedValue({ items: [emptyForm], page: 1, size: 20, total: 1 });
    mocks.getFeedbackForm.mockResolvedValue(emptyForm);
    mocks.listFeedbackFormRows.mockResolvedValue({ items: [], page: 1, size: 50, total: 0 });
    mocks.createFeedbackFormColumn.mockImplementation(async (_formId: string, body: {
      name: string;
      dataType?: 'text' | 'number' | 'boolean' | 'datetime' | 'json';
      description?: string | null;
      isRequired?: boolean;
      displayOrder?: number;
    }) => {
      const nextColumn = {
        columnId: `fixed-${createdColumns.length + 1}`,
        name: body.name,
        dataType: body.dataType ?? 'text',
        description: body.description ?? null,
        isRequired: body.isRequired ?? false,
        displayOrder: body.displayOrder ?? 0,
        createdAt: '2026-07-16T00:00:00.000Z',
        updatedAt: '2026-07-16T00:00:00.000Z',
      };
      createdColumns.push(nextColumn);

      return { ...emptyForm, columns: [...createdColumns] };
    });

    render(<FeedbackSheetPage user={{ userId: 'admin-1', role: 'admin' }} initialJobId="job-1" />);

    await waitFor(() => expect(mocks.createFeedbackFormColumn).toHaveBeenCalledTimes(5));
    expect(mocks.createFeedbackFormColumn.mock.calls.map(([, body]) => body.name)).toEqual([
      '합금',
      '조성',
      '테스트 목적',
      '버그 리포트',
      '실패 예상 원인',
    ]);
    expect(await screen.findByRole('textbox', { name: 'A2 합금 새 응답' })).toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'Row' })).not.toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'Author' })).not.toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'Action' })).not.toBeInTheDocument();
  });

  it('renders backend-provided custom columns in displayOrder and never reseeds a non-empty sheet', async () => {
    // 백엔드/다른 클라이언트가 추가한 컬럼도 그대로 표시해야 한다. 고정 이름으로 걸러내면
    // 숨겨진 필수 컬럼 때문에 row 저장이 항상 400 으로 실패한다.
    const customColumn = {
      ...column,
      columnId: 'microstructure',
      name: '관찰된 미세조직',
      displayOrder: 15,
      isRequired: true,
    };
    const formWithCustomColumn = {
      ...firstForm,
      columns: [columns[1], customColumn, columns[0]],
    };
    mocks.listFeedbackForms.mockResolvedValue({ items: [formWithCustomColumn], page: 1, size: 20, total: 1 });
    mocks.getFeedbackForm.mockResolvedValue(formWithCustomColumn);
    mocks.listFeedbackFormRows.mockResolvedValue({ items: [], page: 1, size: 50, total: 0 });

    render(<FeedbackSheetPage user={{ userId: 'admin-1', role: 'admin' }} initialJobId="job-1" />);

    // displayOrder: 합금(10) → 관찰된 미세조직(15) → 조성(20)
    expect(await screen.findByRole('textbox', { name: 'A2 합금 새 응답' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'B2 관찰된 미세조직 새 응답' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'C2 조성 새 응답' })).toBeInTheDocument();
    expect(mocks.createFeedbackFormColumn).not.toHaveBeenCalled();
  });

  it('creates a sheet from the button-only manager create control', async () => {
    const user = userEvent.setup();
    const createdForm = {
      ...firstForm,
      formId: 'form-3',
      name: 'PFM feedback sheet',
      description: null,
    };
    mocks.createFeedbackForm.mockResolvedValue(createdForm);

    render(<FeedbackSheetPage user={{ userId: 'admin-1', role: 'admin' }} initialJobId="job-1" />);

    await screen.findByRole('button', { name: /First sheet/ });
    expect(screen.queryByText('New sheet')).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText('Sheet name')).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText('Description')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Sheet 생성' }));

    await waitFor(() => expect(mocks.createFeedbackForm).toHaveBeenCalledWith({
      name: 'PFM feedback sheet',
      description: null,
    }));
  });

  it('keeps feedback card textareas compact and preserves Enter newlines', async () => {
    const user = userEvent.setup();
    render(<FeedbackSheetPage user={{ userId: 'admin-1', role: 'admin' }} initialJobId="job-1" />);

    const alloyCell = await screen.findByRole('textbox', { name: 'A4 합금 새 응답' });
    const purposeCell = screen.getByRole('textbox', { name: 'C4 테스트 목적 새 응답' });

    expect(alloyCell.tagName).toBe('TEXTAREA');
    expect(purposeCell.tagName).toBe('TEXTAREA');
    expect(alloyCell).toHaveClass('min-h-11');
    expect(purposeCell).toHaveClass('min-h-11');
    expect(purposeCell).toHaveClass('overflow-hidden');
    expect(purposeCell).toHaveClass('resize-none');
    expect(purposeCell).not.toHaveClass('min-h-24');

    Object.defineProperty(alloyCell, 'scrollHeight', { configurable: true, value: 72 });
    await user.click(alloyCell);
    await user.keyboard('Al{Enter}Si');
    expect(alloyCell).toHaveValue('Al\nSi');
    expect(alloyCell).toHaveStyle({ height: '72px' });

    Object.defineProperty(purposeCell, 'scrollHeight', { configurable: true, value: 96 });
    await user.click(purposeCell);
    await user.keyboard('phase{Shift>}{Enter}{/Shift}check');
    expect(purposeCell).toHaveValue('phase\ncheck');
    expect(purposeCell).toHaveStyle({ height: '96px' });
  });

  it('auto-saves an existing response before switching sheets without a dialog', async () => {
    const user = userEvent.setup();
    render(<FeedbackSheetPage user={{ userId: 'admin-1', role: 'admin' }} initialJobId="job-1" />);

    const firstCell = await screen.findByRole('textbox', { name: 'A2 합금' });
    await user.clear(firstCell);
    await user.type(firstCell, 'Unsaved edit');
    expect(screen.getByText('1 unsaved')).toHaveAttribute('role', 'status');

    await user.click(screen.getByRole('button', { name: /Second sheet/ }));

    expect(screen.queryByRole('alertdialog', { name: /저장하지 않은 응답/ })).not.toBeInTheDocument();
    await waitFor(() => expect(mocks.updateFeedbackFormRow).toHaveBeenCalledWith(
      'form-1',
      'row-1',
      { values: allValues('Unsaved edit') },
    ));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Second sheet' })).toBeInTheDocument());
  });

  it('auto-saves a new response before switching sheets without a dialog', async () => {
    const user = userEvent.setup();
    mocks.createFeedbackFormRow.mockResolvedValue({
      ...rows[0],
      rowId: 'row-new',
      values: allValues('Draft response'),
    });
    render(<FeedbackSheetPage user={{ userId: 'admin-1', role: 'admin' }} initialJobId="job-1" />);

    const newRowCell = await screen.findByRole('textbox', { name: 'A4 합금 새 응답' });
    await user.type(newRowCell, 'Draft response');
    await user.click(screen.getByRole('button', { name: /Second sheet/ }));

    expect(screen.queryByRole('alertdialog', { name: /저장하지 않은 응답/ })).not.toBeInTheDocument();
    await waitFor(() => expect(mocks.createFeedbackFormRow).toHaveBeenCalledWith('form-1', {
      jobId: 'job-1',
      values: allValues('Draft response'),
    }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Second sheet' })).toBeInTheDocument());
  });

  it('does not render spreadsheet row and column metadata in the sheet UI', async () => {
    render(<FeedbackSheetPage user={{ userId: 'admin-1', role: 'admin' }} initialJobId="job-1" />);

    await screen.findByRole('heading', { name: 'First sheet' });

    expect(screen.queryByText(/\brows\b/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/\bcols\b/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/^Row\s+\d+/)).not.toBeInTheDocument();
    expect(screen.queryByText('고정 feedback columns')).not.toBeInTheDocument();
    expect(screen.queryByText('A2')).not.toBeInTheDocument();
  });

  it('saves one row without discarding another dirty row', async () => {
    const user = userEvent.setup();
    render(<FeedbackSheetPage user={{ userId: 'admin-1', role: 'admin' }} initialJobId="job-1" />);

    const firstCell = await screen.findByRole('textbox', { name: 'A2 합금' });
    const secondCell = screen.getByRole('textbox', { name: 'A3 합금' });
    await user.clear(firstCell);
    await user.type(firstCell, 'Saved edit');
    await user.clear(secondCell);
    await user.type(secondCell, 'Still dirty');

    const firstRow = firstCell.closest('[data-feedback-response]');
    expect(firstRow).not.toBeNull();
    await user.click(within(firstRow as HTMLElement).getByRole('button', { name: '저장' }));

    await waitFor(() => expect(mocks.updateFeedbackFormRow).toHaveBeenCalledWith(
      'form-1',
      'row-1',
      { values: allValues('Saved edit') },
    ));
    expect(screen.getByRole('textbox', { name: 'A3 합금' })).toHaveValue('Still dirty');
    expect(screen.getByText('1 unsaved')).toBeInTheDocument();
  });

  it('links an API save failure to the affected row inputs only', async () => {
    const user = userEvent.setup();
    mocks.updateFeedbackFormRow.mockRejectedValueOnce(new Error('Network save failed'));
    render(<FeedbackSheetPage user={{ userId: 'admin-1', role: 'admin' }} initialJobId="job-1" />);

    const firstCell = await screen.findByRole('textbox', { name: 'A2 합금' });
    const secondCell = screen.getByRole('textbox', { name: 'A3 합금' });
    await user.clear(firstCell);
    await user.type(firstCell, 'Will fail');

    const firstRow = firstCell.closest('[data-feedback-response]');
    expect(firstRow).not.toBeNull();
    await user.click(within(firstRow as HTMLElement).getByRole('button', { name: '저장' }));

    await waitFor(() => expect(firstCell).toHaveAttribute('aria-invalid', 'true'));
    const errorId = firstCell.getAttribute('aria-describedby');
    expect(errorId).toBe('feedback-row-row-1-save-error');
    expect(document.getElementById(errorId as string)).toHaveTextContent('Network save failed');
    expect(secondCell).not.toHaveAttribute('aria-invalid');
    expect(secondCell).not.toHaveAttribute('aria-describedby');
  });

  it('ignores a stale sheet response after a faster sheet switch completes', async () => {
    const user = userEvent.setup();
    const firstFormRequest = createDeferred<typeof firstForm>();
    const secondFormRequest = createDeferred<typeof secondForm>();
    const firstRowsRequest = createDeferred<{ items: typeof rows; page: number; size: number; total: number }>();
    const secondRowsRequest = createDeferred<{ items: never[]; page: number; size: number; total: number }>();

    mocks.getFeedbackForm.mockImplementation((formId: string) => (
      formId === 'form-2' ? secondFormRequest.promise : firstFormRequest.promise
    ));
    mocks.listFeedbackFormRows.mockImplementation((formId: string) => (
      formId === 'form-2' ? secondRowsRequest.promise : firstRowsRequest.promise
    ));

    render(<FeedbackSheetPage user={{ userId: 'admin-1', role: 'admin' }} initialJobId="job-1" />);

    await user.click(await screen.findByRole('button', { name: /Second sheet/ }));
    await act(async () => {
      secondFormRequest.resolve(secondForm);
    });
    await waitFor(() => expect(mocks.listFeedbackFormRows).toHaveBeenCalledWith(
      'form-2',
      expect.any(Object),
    ));
    await act(async () => {
      secondRowsRequest.resolve({ items: [], page: 1, size: 50, total: 0 });
    });
    expect(await screen.findByRole('heading', { name: 'Second sheet' })).toBeInTheDocument();

    await act(async () => {
      firstFormRequest.resolve(firstForm);
    });
    await waitFor(() => expect(mocks.listFeedbackFormRows).toHaveBeenCalledWith(
      'form-1',
      expect.any(Object),
    ));
    await act(async () => {
      firstRowsRequest.resolve({ items: rows, page: 1, size: 50, total: rows.length });
    });

    await waitFor(() => expect(screen.getByRole('heading', { name: 'Second sheet' })).toBeInTheDocument());
    expect(screen.queryByRole('heading', { name: 'First sheet' })).not.toBeInTheDocument();
  });

  it('lets an experimenter choose an admin sheet and saves the carried job UUID without exposing job UI', async () => {
    const user = userEvent.setup();
    mocks.createFeedbackFormRow.mockResolvedValue({
      ...rows[0],
      rowId: 'row-3',
      values: { comment: 'Al-Si' },
    });

    render(
      <FeedbackSheetPage
        user={{ userId: 'admin-1', role: 'admin' }}
        initialJobId="job-1"
        mode="experimenter"
      />,
    );

    await waitFor(() => expect(mocks.listFeedbackForms).toHaveBeenCalled());
    expect(screen.getByText('왼쪽 목록에서 이번 실험에 맞는 피드백 시트를 선택하세요.')).toBeInTheDocument();
    expect(mocks.getFeedbackForm).not.toHaveBeenCalled();
    expect(screen.queryByRole('textbox', { name: 'New sheet' })).not.toBeInTheDocument();
    expect(screen.queryByTitle('Sheet 삭제')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /First sheet/ }));

    const newRowCell = await screen.findByRole('textbox', { name: 'A4 합금 새 응답' });
    expect(mocks.createFeedbackFormColumn).not.toHaveBeenCalled();
    expect(mocks.listFeedbackFormRows).toHaveBeenCalledWith('form-1', {
      page: 1,
      size: 100,
      jobId: 'job-1',
    });
    expect(screen.queryByText('job-1')).not.toBeInTheDocument();

    await user.type(newRowCell, 'Al-Si');
    await user.click(screen.getByRole('button', { name: '추가' }));

    await waitFor(() => expect(mocks.createFeedbackFormRow).toHaveBeenCalledWith('form-1', {
      jobId: 'job-1',
      values: { comment: 'Al-Si' },
    }));
  });

  it('blocks experimenter row creation when no job UUID was carried', async () => {
    const user = userEvent.setup();

    render(
      <FeedbackSheetPage
        user={{ userId: 'admin-1', role: 'admin' }}
        initialJobId={null}
        mode="experimenter"
      />,
    );

    expect(await screen.findByText('연결된 실험 컨텍스트가 없습니다')).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: /First sheet/ }));

    expect(await screen.findByRole('button', { name: '추가' })).toBeDisabled();
    expect(mocks.createFeedbackFormRow).not.toHaveBeenCalled();
  });
});
