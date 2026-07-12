'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Columns3,
  FileSpreadsheet,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Table2,
  Trash2,
} from 'lucide-react';

import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import {
  FEEDBACK_FORM_PAGE_SIZE,
  FEEDBACK_FORM_ROW_PAGE_SIZE,
  canUseFeedbackFeature,
  createFeedbackForm,
  createFeedbackFormColumn,
  createFeedbackFormRow,
  deleteFeedbackForm,
  deleteFeedbackFormColumn,
  deleteFeedbackFormRow,
  getFeedbackForm,
  listFeedbackFormRows,
  listFeedbackForms,
  updateFeedbackForm,
  updateFeedbackFormColumn,
  updateFeedbackFormRow,
  type FeedbackColumnDataType,
  type FeedbackForm,
  type FeedbackFormColumn,
  type FeedbackFormRow,
} from '@/lib/api/feedbackForms';
import { cn } from '@/lib/utils';

interface FeedbackSheetUser {
  userId: string;
  role: string;
}

interface FeedbackSheetPageProps {
  user: FeedbackSheetUser;
  initialJobId: string | null;
  embedded?: boolean;
}

interface FeedbackFormDraft {
  name: string;
  description: string;
}

interface FeedbackColumnDraft {
  name: string;
  dataType: FeedbackColumnDataType;
  description: string;
  isRequired: boolean;
  displayOrder: string;
}

interface ActiveSheetCell {
  label: string;
  value: string;
  editable: boolean;
}

const DATA_TYPE_OPTIONS: Array<{ value: FeedbackColumnDataType; label: string }> = [
  { value: 'text', label: 'Text' },
  { value: 'number', label: 'Number' },
  { value: 'boolean', label: 'Boolean' },
  { value: 'datetime', label: 'Datetime' },
  { value: 'json', label: 'JSON' },
];

function createEmptyColumnDraft(): FeedbackColumnDraft {
  return {
    name: '',
    dataType: 'text',
    description: '',
    isRequired: false,
    displayOrder: '0',
  };
}

function createColumnDraft(column: FeedbackFormColumn): FeedbackColumnDraft {
  return {
    name: column.name,
    dataType: column.dataType,
    description: column.description ?? '',
    isRequired: column.isRequired,
    displayOrder: String(column.displayOrder),
  };
}

function createFormDraft(form: FeedbackForm | null): FeedbackFormDraft {
  return {
    name: form?.name ?? '',
    description: form?.description ?? '',
  };
}

function formatDateTime(value: string | null | undefined): string {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString();
}

function getSpreadsheetColumnLabel(index: number): string {
  let value = index + 1;
  let label = '';

  while (value > 0) {
    value -= 1;
    label = String.fromCharCode(65 + (value % 26)) + label;
    value = Math.floor(value / 26);
  }

  return label;
}

function getColumnDisplayOrder(value: string): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function getOrderedColumns(form: FeedbackForm | null): FeedbackFormColumn[] {
  return [...(form?.columns ?? [])].sort((a, b) => (
    a.displayOrder - b.displayOrder
    || new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  ));
}

function createRowDraft(columns: FeedbackFormColumn[], row: FeedbackFormRow | null): Record<string, string> {
  return Object.fromEntries(
    columns.map(column => [column.columnId, row?.values[column.columnId] ?? '']),
  );
}

function hasRequiredRowValues(columns: FeedbackFormColumn[], values: Record<string, string>): boolean {
  return columns.every(column => !column.isRequired || values[column.columnId]?.trim());
}

function getNonEmptyRowValues(columns: FeedbackFormColumn[], values: Record<string, string>): Record<string, string> {
  return Object.fromEntries(
    columns
      .map(column => [column.columnId, values[column.columnId] ?? ''] as const)
      .filter(([, value]) => value.trim().length > 0),
  );
}

function getAllRowValues(columns: FeedbackFormColumn[], values: Record<string, string>): Record<string, string> {
  return Object.fromEntries(
    columns.map(column => [column.columnId, values[column.columnId] ?? '']),
  );
}

function canEditFeedbackRow(row: FeedbackFormRow, user: FeedbackSheetUser): boolean {
  return canUseFeedbackFeature(user.role) && row.authorUserId === user.userId;
}

/**
 * FeedbackSheetPage renders feedback forms as a spreadsheet-like grid.
 */
export function FeedbackSheetPage({ user, initialJobId, embedded = false }: FeedbackSheetPageProps) {
  const router = useRouter();
  const canUseFeedback = canUseFeedbackFeature(user.role);

  const [forms, setForms] = useState<FeedbackForm[]>([]);
  const [selectedFormId, setSelectedFormId] = useState<string | null>(null);
  const [selectedForm, setSelectedForm] = useState<FeedbackForm | null>(null);
  const [rows, setRows] = useState<FeedbackFormRow[]>([]);
  const [activeJobId, setActiveJobId] = useState(initialJobId?.trim() ?? '');
  const [jobIdInput, setJobIdInput] = useState(initialJobId?.trim() ?? '');
  const [newFormDraft, setNewFormDraft] = useState<FeedbackFormDraft>(() => createFormDraft(null));
  const [formDraft, setFormDraft] = useState<FeedbackFormDraft>(() => createFormDraft(null));
  const [newColumnDraft, setNewColumnDraft] = useState<FeedbackColumnDraft>(() => createEmptyColumnDraft());
  const [columnDrafts, setColumnDrafts] = useState<Record<string, FeedbackColumnDraft>>({});
  const [newRowDraft, setNewRowDraft] = useState<Record<string, string>>({});
  const [rowValueDrafts, setRowValueDrafts] = useState<Record<string, Record<string, string>>>({});
  const [dirtyRowIds, setDirtyRowIds] = useState<Set<string>>(() => new Set());
  const [activeCell, setActiveCell] = useState<ActiveSheetCell | null>(null);
  const [loadingForms, setLoadingForms] = useState(false);
  const [loadingSheet, setLoadingSheet] = useState(false);
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const [error, setError] = useState<unknown | null>(null);

  const orderedColumns = useMemo(() => getOrderedColumns(selectedForm), [selectedForm]);
  const sheetGridHeaders = useMemo(() => [
    'Row',
    'Author',
    ...orderedColumns.map(column => column.name),
  ], [orderedColumns]);

  const loadForms = useCallback(async () => {
    setLoadingForms(true);
    setError(null);
    try {
      const response = await listFeedbackForms({ page: 1, size: FEEDBACK_FORM_PAGE_SIZE });
      setForms(response.items);
      setSelectedFormId(current => {
        if (current && response.items.some(form => form.formId === current)) return current;
        return response.items[0]?.formId ?? null;
      });
    } catch (loadError) {
      setError(loadError);
    } finally {
      setLoadingForms(false);
    }
  }, []);

  const loadSelectedSheet = useCallback(async () => {
    if (!selectedFormId) {
      setSelectedForm(null);
      setRows([]);
      return;
    }

    setLoadingSheet(true);
    setError(null);
    try {
      const [form, rowResponse] = await Promise.all([
        getFeedbackForm(selectedFormId),
        listFeedbackFormRows(selectedFormId, {
          page: 1,
          size: FEEDBACK_FORM_ROW_PAGE_SIZE,
          jobId: activeJobId || undefined,
        }),
      ]);
      setSelectedForm(form);
      setRows(rowResponse.items);
      setFormDraft(createFormDraft(form));
      setColumnDrafts(Object.fromEntries(
        form.columns.map(column => [column.columnId, createColumnDraft(column)]),
      ));
    } catch (loadError) {
      setError(loadError);
    } finally {
      setLoadingSheet(false);
    }
  }, [activeJobId, selectedFormId]);

  useEffect(() => {
    if (!canUseFeedback) return;
    void loadForms();
  }, [canUseFeedback, loadForms]);

  useEffect(() => {
    if (!canUseFeedback) return;
    void loadSelectedSheet();
  }, [canUseFeedback, loadSelectedSheet]);

  useEffect(() => {
    const nextJobId = initialJobId?.trim() ?? '';
    setActiveJobId(nextJobId);
    setJobIdInput(nextJobId);
    setActiveCell(null);
  }, [initialJobId]);

  useEffect(() => {
    setRowValueDrafts(Object.fromEntries(
      rows.map(row => [row.rowId, createRowDraft(orderedColumns, row)]),
    ));
    setDirtyRowIds(new Set());
    setNewRowDraft(createRowDraft(orderedColumns, null));
    setActiveCell(null);
  }, [orderedColumns, rows, selectedForm?.formId]);

  const refreshAll = useCallback(async () => {
    await loadForms();
    await loadSelectedSheet();
  }, [loadForms, loadSelectedSheet]);

  const updateNewRowDraftValue = useCallback((columnId: string, value: string) => {
    setNewRowDraft(prev => ({
      ...prev,
      [columnId]: value,
    }));
  }, []);

  const updateExistingRowDraftValue = useCallback((
    row: FeedbackFormRow,
    column: FeedbackFormColumn,
    value: string,
    cellLabel: string,
  ) => {
    setRowValueDrafts(prev => ({
      ...prev,
      [row.rowId]: {
        ...(prev[row.rowId] ?? createRowDraft(orderedColumns, row)),
        [column.columnId]: value,
      },
    }));
    setDirtyRowIds(prev => {
      const next = new Set(prev);
      next.add(row.rowId);
      return next;
    });
    setActiveCell({ label: cellLabel, value, editable: true });
  }, [orderedColumns]);

  const createForm = async () => {
    const name = newFormDraft.name.trim();
    if (!name) {
      setError(new Error('Sheet 이름을 입력하세요.'));
      return;
    }

    setPendingAction('create-form');
    setError(null);
    try {
      const form = await createFeedbackForm({
        name,
        description: newFormDraft.description.trim() || null,
      });
      setSelectedFormId(form.formId);
      setSelectedForm(form);
      setFormDraft(createFormDraft(form));
      setNewFormDraft(createFormDraft(null));
      await loadForms();
    } catch (actionError) {
      setError(actionError);
    } finally {
      setPendingAction(null);
    }
  };

  const saveForm = async () => {
    if (!selectedForm) return;
    const name = formDraft.name.trim();
    if (!name) {
      setError(new Error('Sheet 이름을 입력하세요.'));
      return;
    }

    setPendingAction('save-form');
    setError(null);
    try {
      const form = await updateFeedbackForm(selectedForm.formId, {
        name,
        description: formDraft.description.trim() || null,
      });
      setSelectedForm(form);
      setFormDraft(createFormDraft(form));
      await loadForms();
    } catch (actionError) {
      setError(actionError);
    } finally {
      setPendingAction(null);
    }
  };

  const removeForm = async () => {
    if (!selectedForm) return;
    if (!window.confirm(`Delete sheet "${selectedForm.name}"?`)) return;

    setPendingAction('delete-form');
    setError(null);
    try {
      await deleteFeedbackForm(selectedForm.formId);
      setSelectedFormId(null);
      setSelectedForm(null);
      setRows([]);
      await loadForms();
    } catch (actionError) {
      setError(actionError);
    } finally {
      setPendingAction(null);
    }
  };

  const addColumn = async () => {
    if (!selectedForm) return;
    const name = newColumnDraft.name.trim();
    if (!name) {
      setError(new Error('Column 이름을 입력하세요.'));
      return;
    }

    setPendingAction('create-column');
    setError(null);
    try {
      const form = await createFeedbackFormColumn(selectedForm.formId, {
        name,
        dataType: newColumnDraft.dataType,
        description: newColumnDraft.description.trim() || null,
        isRequired: newColumnDraft.isRequired,
        displayOrder: getColumnDisplayOrder(newColumnDraft.displayOrder),
      });
      setSelectedForm(form);
      setColumnDrafts(Object.fromEntries(
        form.columns.map(column => [column.columnId, createColumnDraft(column)]),
      ));
      setNewColumnDraft(createEmptyColumnDraft());
      await loadSelectedSheet();
    } catch (actionError) {
      setError(actionError);
    } finally {
      setPendingAction(null);
    }
  };

  const saveColumn = async (column: FeedbackFormColumn) => {
    if (!selectedForm) return;
    const draft = columnDrafts[column.columnId];
    if (!draft?.name.trim()) {
      setError(new Error('Column 이름을 입력하세요.'));
      return;
    }

    setPendingAction(`save-column:${column.columnId}`);
    setError(null);
    try {
      const form = await updateFeedbackFormColumn(selectedForm.formId, column.columnId, {
        name: draft.name.trim(),
        dataType: draft.dataType,
        description: draft.description.trim() || null,
        isRequired: draft.isRequired,
        displayOrder: getColumnDisplayOrder(draft.displayOrder),
      });
      setSelectedForm(form);
      setColumnDrafts(Object.fromEntries(
        form.columns.map(item => [item.columnId, createColumnDraft(item)]),
      ));
      await loadSelectedSheet();
    } catch (actionError) {
      setError(actionError);
    } finally {
      setPendingAction(null);
    }
  };

  const removeColumn = async (column: FeedbackFormColumn) => {
    if (!selectedForm) return;
    if (!window.confirm(`Delete column "${column.name}"?`)) return;

    setPendingAction(`delete-column:${column.columnId}`);
    setError(null);
    try {
      await deleteFeedbackFormColumn(selectedForm.formId, column.columnId);
      await loadSelectedSheet();
    } catch (actionError) {
      setError(actionError);
    } finally {
      setPendingAction(null);
    }
  };

  const saveNewRow = async () => {
    if (!selectedForm) return;
    const jobId = activeJobId.trim();
    if (!jobId) {
      setError(new Error('Job ID가 필요합니다.'));
      return;
    }
    if (!hasRequiredRowValues(orderedColumns, newRowDraft)) {
      setError(new Error('필수 column 값을 입력하세요.'));
      return;
    }

    const values = getNonEmptyRowValues(orderedColumns, newRowDraft);
    if (Object.keys(values).length === 0) {
      setError(new Error('저장할 값을 하나 이상 입력하세요.'));
      return;
    }

    setPendingAction('save-row');
    setError(null);
    try {
      await createFeedbackFormRow(selectedForm.formId, { jobId, values });
      setNewRowDraft(createRowDraft(orderedColumns, null));
      await loadSelectedSheet();
    } catch (actionError) {
      setError(actionError);
    } finally {
      setPendingAction(null);
    }
  };

  const saveExistingRow = async (row: FeedbackFormRow) => {
    if (!selectedForm || !canEditFeedbackRow(row, user)) return;

    const draft = rowValueDrafts[row.rowId] ?? createRowDraft(orderedColumns, row);
    if (!hasRequiredRowValues(orderedColumns, draft)) {
      setError(new Error('필수 column 값을 입력하세요.'));
      return;
    }

    const values = getAllRowValues(orderedColumns, draft);
    if (Object.keys(getNonEmptyRowValues(orderedColumns, values)).length === 0) {
      setError(new Error('저장할 값을 하나 이상 입력하세요.'));
      return;
    }

    setPendingAction(`save-row:${row.rowId}`);
    setError(null);
    try {
      await updateFeedbackFormRow(selectedForm.formId, row.rowId, { values });
      setDirtyRowIds(prev => {
        const next = new Set(prev);
        next.delete(row.rowId);
        return next;
      });
      await loadSelectedSheet();
    } catch (actionError) {
      setError(actionError);
    } finally {
      setPendingAction(null);
    }
  };

  const removeRow = async (row: FeedbackFormRow) => {
    if (!selectedForm || !canEditFeedbackRow(row, user)) return;
    if (!window.confirm('Delete this feedback row?')) return;

    setPendingAction(`delete-row:${row.rowId}`);
    setError(null);
    try {
      await deleteFeedbackFormRow(selectedForm.formId, row.rowId);
      setDirtyRowIds(prev => {
        const next = new Set(prev);
        next.delete(row.rowId);
        return next;
      });
      await loadSelectedSheet();
    } catch (actionError) {
      setError(actionError);
    } finally {
      setPendingAction(null);
    }
  };

  if (!canUseFeedback) {
    return (
      <main className={embedded ? 'min-h-0 bg-transparent p-0' : 'min-h-[70vh] bg-slate-50 px-4 py-8'}>
        <div className={embedded ? 'rounded-lg border bg-white p-6 shadow-sm' : 'mx-auto max-w-3xl rounded-lg border bg-white p-6 shadow-sm'}>
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>접근 권한이 없습니다</AlertTitle>
            <AlertDescription>
              Feedback sheet 기능은 ADMIN 또는 KMU_CMSL 권한 계정만 사용할 수 있습니다.
            </AlertDescription>
          </Alert>
          {!embedded && (
            <Button className="mt-4" variant="outline" onClick={() => router.push('/simulation2')}>
              <ArrowLeft className="h-4 w-4" />
              워크벤치로 돌아가기
            </Button>
          )}
        </div>
      </main>
    );
  }

  return (
    <main className={embedded ? 'min-h-0 bg-transparent p-0' : 'min-h-screen bg-slate-50 px-4 py-6'}>
      <div className={embedded ? 'flex flex-col gap-4' : 'mx-auto flex max-w-7xl flex-col gap-4'}>
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-white px-4 py-3 shadow-sm">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="h-5 w-5 text-emerald-700" />
              <h1 className="text-lg font-semibold text-slate-950">Feedback Sheet</h1>
              <Badge variant="outline">{user.role}</Badge>
            </div>
            <p className="mt-1 truncate text-xs text-slate-500">
              {activeJobId ? `Job ${activeJobId}` : 'Job ID를 입력하면 row 조회와 작성이 가능합니다.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {!embedded && (
              <Button type="button" variant="outline" size="sm" onClick={() => router.push('/simulation2')}>
                <ArrowLeft className="h-4 w-4" />
                워크벤치
              </Button>
            )}
            <Button type="button" variant="outline" size="sm" onClick={() => void refreshAll()}>
              {loadingForms || loadingSheet ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              새로고침
            </Button>
          </div>
        </header>

        {error !== null && (
          <ApiErrorNotice error={error} showDetails audience="admin" />
        )}

        <div className="grid gap-4 xl:grid-cols-[260px_minmax(0,1fr)]">
          <section className="overflow-hidden rounded-lg border border-slate-300 bg-white shadow-sm">
            <div className="flex items-center justify-between gap-2 border-b border-slate-300 bg-slate-100 px-3 py-2">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
                <h2 className="text-sm font-semibold text-slate-800">Sheets</h2>
              </div>
              {loadingForms && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
            </div>
            <div className="max-h-[420px] overflow-y-auto">
              {forms.length === 0 && !loadingForms ? (
                <p className="px-3 py-4 text-xs text-muted-foreground">생성된 sheet가 없습니다.</p>
              ) : (
                forms.map((form, index) => (
                  <button
                    key={form.formId}
                    type="button"
                    className={cn(
                      'grid w-full grid-cols-[32px_minmax(0,1fr)] border-b border-slate-200 text-left text-xs transition last:border-b-0',
                      selectedFormId === form.formId
                        ? 'bg-emerald-50 text-emerald-900'
                        : 'bg-white text-slate-700 hover:bg-slate-50',
                    )}
                    onClick={() => setSelectedFormId(form.formId)}
                  >
                    <span className="flex items-center justify-center border-r border-slate-200 bg-slate-50 font-mono text-[11px] text-slate-500">
                      {index + 1}
                    </span>
                    <span className="min-w-0 px-3 py-2">
                      <span className="block truncate font-medium">{form.name}</span>
                      <span className="mt-0.5 block truncate text-[10px] text-muted-foreground">
                        {form.description || form.formId}
                      </span>
                    </span>
                  </button>
                ))
              )}
            </div>
            <div className="border-t border-slate-300 bg-slate-50 px-3 py-3">
              <div className="grid gap-2">
                <Label htmlFor="new-feedback-form-name" className="text-xs">New sheet</Label>
                <Input
                  id="new-feedback-form-name"
                  value={newFormDraft.name}
                  onChange={(event) => setNewFormDraft(prev => ({ ...prev, name: event.target.value }))}
                  placeholder="Sheet name"
                  className="h-8 rounded-sm border-slate-300 bg-white text-xs"
                />
                <Textarea
                  value={newFormDraft.description}
                  onChange={(event) => setNewFormDraft(prev => ({ ...prev, description: event.target.value }))}
                  placeholder="Description"
                  className="min-h-16 rounded-sm border-slate-300 bg-white text-xs"
                />
                <Button
                  type="button"
                  size="sm"
                  className="h-8 w-full text-xs"
                  disabled={pendingAction === 'create-form'}
                  onClick={() => void createForm()}
                >
                  {pendingAction === 'create-form' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                  Sheet 생성
                </Button>
              </div>
            </div>
          </section>

          <section className="min-w-0 overflow-hidden rounded-lg border border-slate-300 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-300 bg-[#f8fbf8] px-3 py-2">
              <div className="flex min-w-0 items-center gap-2">
                <Table2 className="h-4 w-4 text-emerald-700" />
                <h2 className="truncate text-sm font-semibold text-slate-800">{selectedForm?.name ?? 'Sheet 선택 필요'}</h2>
                {selectedForm && (
                  <>
                    <Badge variant="outline" className="bg-white">{rows.length} rows</Badge>
                    <Badge variant="outline" className="bg-white">{orderedColumns.length} cols</Badge>
                  </>
                )}
              </div>
              <div className="flex min-w-[300px] items-center gap-2">
                <Label htmlFor="feedback-job-id" className="text-xs text-slate-600">Job ID</Label>
                <Input
                  id="feedback-job-id"
                  value={jobIdInput}
                  onChange={(event) => setJobIdInput(event.target.value)}
                  className="h-8 min-w-0 flex-1 rounded-sm border-slate-300 bg-white font-mono text-xs"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs"
                  onClick={() => {
                    setActiveJobId(jobIdInput.trim());
                    setActiveCell(null);
                  }}
                >
                  조회
                </Button>
              </div>
            </div>

            {selectedForm && (
              <>
                <div className="grid gap-2 border-b border-slate-300 bg-white px-3 py-2 lg:grid-cols-[minmax(160px,1fr)_minmax(220px,2fr)_auto]">
                  <div>
                    <Label htmlFor="selected-feedback-form-name" className="text-[11px] text-slate-500">Sheet name</Label>
                    <Input
                      id="selected-feedback-form-name"
                      value={formDraft.name}
                      onChange={(event) => setFormDraft(prev => ({ ...prev, name: event.target.value }))}
                      className="h-8 rounded-sm border-slate-300 text-xs"
                    />
                  </div>
                  <div>
                    <Label htmlFor="selected-feedback-form-description" className="text-[11px] text-slate-500">Description</Label>
                    <Input
                      id="selected-feedback-form-description"
                      value={formDraft.description}
                      onChange={(event) => setFormDraft(prev => ({ ...prev, description: event.target.value }))}
                      className="h-8 rounded-sm border-slate-300 text-xs"
                    />
                  </div>
                  <div className="flex items-end gap-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 text-xs"
                      disabled={pendingAction === 'save-form'}
                      onClick={() => void saveForm()}
                    >
                      {pendingAction === 'save-form' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                      저장
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-destructive"
                      disabled={pendingAction === 'delete-form'}
                      title="Sheet 삭제"
                      onClick={() => void removeForm()}
                    >
                      {pendingAction === 'delete-form' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-[88px_minmax(0,1fr)] border-b border-slate-300 bg-white">
                  <div className="border-r border-slate-300 px-3 py-2 font-mono text-xs text-slate-600">
                    {activeCell?.label ?? 'A1'}
                  </div>
                  <Input
                    readOnly
                    value={activeCell?.value ?? ''}
                    placeholder="셀을 선택하세요"
                    className="h-9 rounded-none border-0 bg-white px-3 font-mono text-xs shadow-none focus-visible:ring-0"
                  />
                </div>
              </>
            )}

            {loadingSheet ? (
              <div className="flex min-h-72 items-center justify-center">
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              </div>
            ) : selectedForm ? (
              <>
                <div className="overflow-auto">
                  <Table className="min-w-[980px] border-collapse text-xs">
                    <TableHeader className="[&_tr]:border-0">
                      <TableRow className="border-0 bg-slate-100 hover:bg-slate-100">
                        <TableHead className="sticky left-0 z-20 h-7 w-12 border border-slate-300 bg-slate-200 p-1 text-center text-[11px] font-medium text-slate-500" />
                        {sheetGridHeaders.map((header, index) => (
                          <TableHead
                            key={`${header}-${index}`}
                            className="h-7 min-w-36 border border-slate-300 bg-slate-100 p-1 text-center font-mono text-[11px] font-medium text-slate-500"
                          >
                            {getSpreadsheetColumnLabel(index)}
                          </TableHead>
                        ))}
                        <TableHead className="h-7 w-28 border border-slate-300 bg-slate-100 p-1 text-center text-[11px] font-medium text-slate-500" />
                      </TableRow>
                      <TableRow className="border-0 bg-slate-50 hover:bg-slate-50">
                        <TableHead className="sticky left-0 z-20 h-9 w-12 border border-slate-300 bg-slate-200 p-1 text-center font-mono text-[11px] font-medium text-slate-600">
                          1
                        </TableHead>
                        <TableHead className="h-9 w-36 border border-slate-300 bg-slate-50 px-2 py-1 font-medium text-slate-700">Row</TableHead>
                        <TableHead className="h-9 w-36 border border-slate-300 bg-slate-50 px-2 py-1 font-medium text-slate-700">Author</TableHead>
                        {orderedColumns.map(column => (
                          <TableHead key={column.columnId} className="h-9 min-w-40 border border-slate-300 bg-slate-50 px-2 py-1 font-medium text-slate-700">
                            <span className="flex min-w-0 items-center gap-1">
                              <span className="truncate">{column.name}</span>
                              {column.isRequired && <Badge variant="secondary" className="h-5 px-1.5 text-[10px]">required</Badge>}
                            </span>
                          </TableHead>
                        ))}
                        <TableHead className="h-9 w-28 border border-slate-300 bg-slate-50 px-2 py-1 text-right font-medium text-slate-700">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rows.map((row, rowIndex) => {
                        const canEditRow = canEditFeedbackRow(row, user);
                        const draft = rowValueDrafts[row.rowId] ?? createRowDraft(orderedColumns, row);
                        const rowIsDirty = dirtyRowIds.has(row.rowId);

                        return (
                          <TableRow key={row.rowId} className="border-0 hover:bg-blue-50/70">
                            <TableCell className="sticky left-0 z-10 h-9 w-12 border border-slate-300 bg-slate-100 p-1 text-center font-mono text-[11px] text-slate-600">
                              {rowIndex + 2}
                            </TableCell>
                            <TableCell
                              className="h-9 max-w-40 cursor-cell border border-slate-300 px-2 py-1 font-mono text-xs"
                              onClick={() => setActiveCell({
                                label: `A${rowIndex + 2}`,
                                value: row.rowId,
                                editable: false,
                              })}
                            >
                              <div className="truncate" title={row.rowId}>{row.rowId.slice(0, 12)}</div>
                              <div className="mt-0.5 text-[10px] text-muted-foreground">{formatDateTime(row.updatedAt)}</div>
                            </TableCell>
                            <TableCell
                              className="h-9 max-w-40 cursor-cell border border-slate-300 px-2 py-1 font-mono text-xs"
                              onClick={() => setActiveCell({
                                label: `B${rowIndex + 2}`,
                                value: row.authorUserId,
                                editable: false,
                              })}
                            >
                              {row.authorUserId.slice(0, 12)}
                            </TableCell>
                            {orderedColumns.map((column, columnIndex) => {
                              const cellLabel = `${getSpreadsheetColumnLabel(columnIndex + 2)}${rowIndex + 2}`;
                              const cellValue = draft[column.columnId] ?? '';

                              return (
                                <TableCell key={column.columnId} className="h-9 min-w-40 border border-slate-300 p-0">
                                  {canEditRow ? (
                                    <Input
                                      value={cellValue}
                                      onFocus={() => setActiveCell({ label: cellLabel, value: cellValue, editable: true })}
                                      onChange={(event) => updateExistingRowDraftValue(row, column, event.target.value, cellLabel)}
                                      className="h-9 rounded-none border-0 bg-transparent px-2 text-xs shadow-none focus-visible:bg-white focus-visible:ring-1 focus-visible:ring-emerald-600"
                                    />
                                  ) : (
                                    <button
                                      type="button"
                                      className="h-9 w-full truncate px-2 text-left text-xs"
                                      title={cellValue}
                                      onClick={() => setActiveCell({ label: cellLabel, value: cellValue, editable: false })}
                                    >
                                      {cellValue || '-'}
                                    </button>
                                  )}
                                </TableCell>
                              );
                            })}
                            <TableCell className="h-9 border border-slate-300 px-2 py-1 text-right">
                              {canEditRow && (
                                <div className="flex justify-end gap-1">
                                  <Button
                                    type="button"
                                    variant={rowIsDirty ? 'default' : 'outline'}
                                    size="sm"
                                    className="h-7 px-2 text-xs"
                                    disabled={!rowIsDirty || pendingAction === `save-row:${row.rowId}`}
                                    onClick={() => void saveExistingRow(row)}
                                  >
                                    {pendingAction === `save-row:${row.rowId}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                                    저장
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    className="h-7 w-7 text-destructive"
                                    title="Row 삭제"
                                    disabled={pendingAction === `delete-row:${row.rowId}`}
                                    onClick={() => void removeRow(row)}
                                  >
                                    {pendingAction === `delete-row:${row.rowId}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                                  </Button>
                                </div>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })}

                      <TableRow className="border-0 bg-emerald-50/40 hover:bg-emerald-50/60">
                        <TableCell className="sticky left-0 z-10 h-9 w-12 border border-slate-300 bg-slate-100 p-1 text-center font-mono text-[11px] text-slate-600">
                          {rows.length + 2}
                        </TableCell>
                        <TableCell className="h-9 border border-slate-300 px-2 py-1 font-mono text-xs text-slate-500">
                          new
                        </TableCell>
                        <TableCell className="h-9 border border-slate-300 px-2 py-1 font-mono text-xs text-slate-500">
                          me
                        </TableCell>
                        {orderedColumns.map((column, columnIndex) => {
                          const cellLabel = `${getSpreadsheetColumnLabel(columnIndex + 2)}${rows.length + 2}`;
                          const cellValue = newRowDraft[column.columnId] ?? '';

                          return (
                            <TableCell key={column.columnId} className="h-9 min-w-40 border border-slate-300 p-0">
                              <Input
                                value={cellValue}
                                onFocus={() => setActiveCell({ label: cellLabel, value: cellValue, editable: true })}
                                onChange={(event) => {
                                  updateNewRowDraftValue(column.columnId, event.target.value);
                                  setActiveCell({ label: cellLabel, value: event.target.value, editable: true });
                                }}
                                className="h-9 rounded-none border-0 bg-transparent px-2 text-xs shadow-none focus-visible:bg-white focus-visible:ring-1 focus-visible:ring-emerald-600"
                              />
                            </TableCell>
                          );
                        })}
                        <TableCell className="h-9 border border-slate-300 px-2 py-1 text-right">
                          <Button
                            type="button"
                            size="sm"
                            className="h-7 px-2 text-xs"
                            disabled={pendingAction === 'save-row' || !activeJobId || orderedColumns.length === 0}
                            onClick={() => void saveNewRow()}
                          >
                            {pendingAction === 'save-row' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                            추가
                          </Button>
                        </TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </div>

                <div className="border-t border-slate-300 bg-slate-50">
                  <div className="flex items-center gap-2 border-b border-slate-300 px-3 py-2">
                    <Columns3 className="h-4 w-4 text-slate-600" />
                    <h3 className="text-sm font-semibold text-slate-800">Column formats</h3>
                  </div>
                  <div className="overflow-x-auto">
                    <Table className="min-w-[860px] border-collapse text-xs">
                      <TableHeader className="[&_tr]:border-0">
                        <TableRow className="border-0 bg-slate-100 hover:bg-slate-100">
                          <TableHead className="w-24 border border-slate-300 px-2 py-1 text-slate-600">Order</TableHead>
                          <TableHead className="min-w-44 border border-slate-300 px-2 py-1 text-slate-600">Name</TableHead>
                          <TableHead className="w-36 border border-slate-300 px-2 py-1 text-slate-600">Type</TableHead>
                          <TableHead className="w-28 border border-slate-300 px-2 py-1 text-slate-600">Required</TableHead>
                          <TableHead className="min-w-52 border border-slate-300 px-2 py-1 text-slate-600">Description</TableHead>
                          <TableHead className="w-24 border border-slate-300 px-2 py-1 text-right text-slate-600">Action</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {orderedColumns.map(column => {
                          const draft = columnDrafts[column.columnId] ?? createColumnDraft(column);
                          return (
                            <TableRow key={column.columnId} className="border-0 hover:bg-white">
                              <TableCell className="border border-slate-300 bg-white p-1">
                                <Input
                                  value={draft.displayOrder}
                                  onChange={(event) => setColumnDrafts(prev => ({
                                    ...prev,
                                    [column.columnId]: { ...draft, displayOrder: event.target.value },
                                  }))}
                                  className="h-7 rounded-sm border-slate-300 px-2 text-xs"
                                  inputMode="numeric"
                                />
                              </TableCell>
                              <TableCell className="border border-slate-300 bg-white p-1">
                                <Input
                                  value={draft.name}
                                  onChange={(event) => setColumnDrafts(prev => ({
                                    ...prev,
                                    [column.columnId]: { ...draft, name: event.target.value },
                                  }))}
                                  className="h-7 rounded-sm border-slate-300 px-2 text-xs"
                                />
                              </TableCell>
                              <TableCell className="border border-slate-300 bg-white p-1">
                                <Select
                                  value={draft.dataType}
                                  onValueChange={(value) => setColumnDrafts(prev => ({
                                    ...prev,
                                    [column.columnId]: { ...draft, dataType: value as FeedbackColumnDataType },
                                  }))}
                                >
                                  <SelectTrigger className="h-7 rounded-sm border-slate-300 text-xs">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {DATA_TYPE_OPTIONS.map(option => (
                                      <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </TableCell>
                              <TableCell className="border border-slate-300 bg-white px-2 py-1">
                                <label className="flex items-center gap-2 text-xs">
                                  <Checkbox
                                    checked={draft.isRequired}
                                    onCheckedChange={(checked) => setColumnDrafts(prev => ({
                                      ...prev,
                                      [column.columnId]: { ...draft, isRequired: checked === true },
                                    }))}
                                  />
                                  Required
                                </label>
                              </TableCell>
                              <TableCell className="border border-slate-300 bg-white p-1">
                                <Input
                                  value={draft.description}
                                  onChange={(event) => setColumnDrafts(prev => ({
                                    ...prev,
                                    [column.columnId]: { ...draft, description: event.target.value },
                                  }))}
                                  className="h-7 rounded-sm border-slate-300 px-2 text-xs"
                                  placeholder="Description"
                                />
                              </TableCell>
                              <TableCell className="border border-slate-300 bg-white px-2 py-1 text-right">
                                <div className="flex justify-end gap-1">
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="icon"
                                    className="h-7 w-7"
                                    disabled={pendingAction === `save-column:${column.columnId}`}
                                    title="Column 저장"
                                    onClick={() => void saveColumn(column)}
                                  >
                                    {pendingAction === `save-column:${column.columnId}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    className="h-7 w-7 text-destructive"
                                    disabled={pendingAction === `delete-column:${column.columnId}`}
                                    title="Column 삭제"
                                    onClick={() => void removeColumn(column)}
                                  >
                                    {pendingAction === `delete-column:${column.columnId}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                                  </Button>
                                </div>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                        <TableRow className="border-0 bg-white hover:bg-white">
                          <TableCell className="border border-slate-300 p-1">
                            <Input
                              value={newColumnDraft.displayOrder}
                              onChange={(event) => setNewColumnDraft(prev => ({ ...prev, displayOrder: event.target.value }))}
                              className="h-7 rounded-sm border-slate-300 px-2 text-xs"
                              inputMode="numeric"
                            />
                          </TableCell>
                          <TableCell className="border border-slate-300 p-1">
                            <Input
                              value={newColumnDraft.name}
                              onChange={(event) => setNewColumnDraft(prev => ({ ...prev, name: event.target.value }))}
                              className="h-7 rounded-sm border-slate-300 px-2 text-xs"
                              placeholder="New column name"
                            />
                          </TableCell>
                          <TableCell className="border border-slate-300 p-1">
                            <Select
                              value={newColumnDraft.dataType}
                              onValueChange={(value) => setNewColumnDraft(prev => ({
                                ...prev,
                                dataType: value as FeedbackColumnDataType,
                              }))}
                            >
                              <SelectTrigger className="h-7 rounded-sm border-slate-300 text-xs">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {DATA_TYPE_OPTIONS.map(option => (
                                  <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </TableCell>
                          <TableCell className="border border-slate-300 px-2 py-1">
                            <label className="flex items-center gap-2 text-xs">
                              <Checkbox
                                checked={newColumnDraft.isRequired}
                                onCheckedChange={(checked) => setNewColumnDraft(prev => ({
                                  ...prev,
                                  isRequired: checked === true,
                                }))}
                              />
                              Required
                            </label>
                          </TableCell>
                          <TableCell className="border border-slate-300 p-1">
                            <Input
                              value={newColumnDraft.description}
                              onChange={(event) => setNewColumnDraft(prev => ({ ...prev, description: event.target.value }))}
                              className="h-7 rounded-sm border-slate-300 px-2 text-xs"
                              placeholder="Description"
                            />
                          </TableCell>
                          <TableCell className="border border-slate-300 px-2 py-1 text-right">
                            <Button
                              type="button"
                              size="sm"
                              className="h-7 px-2 text-xs"
                              disabled={pendingAction === 'create-column'}
                              onClick={() => void addColumn()}
                            >
                              {pendingAction === 'create-column' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                              추가
                            </Button>
                          </TableCell>
                        </TableRow>
                      </TableBody>
                    </Table>
                  </div>
                </div>
              </>
            ) : (
              <p className="p-4 text-sm text-muted-foreground">Sheet를 선택하세요.</p>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
