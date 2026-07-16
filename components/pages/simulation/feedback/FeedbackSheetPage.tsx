'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
  deleteFeedbackFormRow,
  getFeedbackForm,
  listFeedbackFormRows,
  listFeedbackForms,
  updateFeedbackForm,
  updateFeedbackFormRow,
  type FeedbackColumnDataType,
  type FeedbackForm,
  type FeedbackFormColumn,
  type FeedbackFormRow,
} from '@/lib/api/feedbackForms';
import { getErrorMessage } from '@/lib/cmsUtils';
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

interface ActiveSheetCell {
  label: string;
  value: string;
  editable: boolean;
}

interface FixedFeedbackColumnSpec {
  name: string;
  dataType: FeedbackColumnDataType;
  description: string;
  isRequired: boolean;
  displayOrder: number;
}

const FIXED_FEEDBACK_COLUMNS: FixedFeedbackColumnSpec[] = [
  {
    name: '합금',
    dataType: 'text',
    description: '시뮬레이션 대상 합금 이름',
    isRequired: false,
    displayOrder: 10,
  },
  {
    name: '조성',
    dataType: 'text',
    description: '합금 조성 또는 주요 구성 정보',
    isRequired: false,
    displayOrder: 20,
  },
  {
    name: '테스트 목적',
    dataType: 'text',
    description: '이번 job으로 확인하려는 테스트 목적',
    isRequired: false,
    displayOrder: 30,
  },
  {
    name: '버그 리포트',
    dataType: 'text',
    description: '실행 중 발견한 문제나 재현 정보',
    isRequired: false,
    displayOrder: 40,
  },
  {
    name: '실패 예상 원인',
    dataType: 'text',
    description: '실패했거나 실패할 것으로 예상되는 원인',
    isRequired: false,
    displayOrder: 50,
  },
];

function getColumnNameKey(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLocaleLowerCase();
}

function getFixedFeedbackColumns(form: FeedbackForm | null): FeedbackFormColumn[] {
  const columnsByName = new Map(
    (form?.columns ?? []).map(column => [getColumnNameKey(column.name), column]),
  );

  return FIXED_FEEDBACK_COLUMNS.flatMap(spec => {
    const column = columnsByName.get(getColumnNameKey(spec.name));
    return column ? [column] : [];
  });
}

async function ensureFixedFeedbackColumns(form: FeedbackForm): Promise<FeedbackForm> {
  let currentForm = form;

  for (const spec of FIXED_FEEDBACK_COLUMNS) {
    const hasColumn = currentForm.columns.some(column => (
      getColumnNameKey(column.name) === getColumnNameKey(spec.name)
    ));
    if (hasColumn) continue;

    currentForm = await createFeedbackFormColumn(currentForm.formId, {
      name: spec.name,
      dataType: spec.dataType,
      description: spec.description,
      isRequired: spec.isRequired,
      displayOrder: spec.displayOrder,
    });
  }

  return currentForm;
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
  const [newRowDraft, setNewRowDraft] = useState<Record<string, string>>({});
  const [rowValueDrafts, setRowValueDrafts] = useState<Record<string, Record<string, string>>>({});
  const [dirtyRowIds, setDirtyRowIds] = useState<Set<string>>(() => new Set());
  const [rowSaveErrors, setRowSaveErrors] = useState<Record<string, string>>({});
  const dirtyRowIdsRef = useRef(dirtyRowIds);
  dirtyRowIdsRef.current = dirtyRowIds;
  const rowDraftContextRef = useRef('');
  const [activeCell, setActiveCell] = useState<ActiveSheetCell | null>(null);
  const [loadingForms, setLoadingForms] = useState(false);
  const [loadingSheet, setLoadingSheet] = useState(false);
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const [error, setError] = useState<unknown | null>(null);
  const [guardedActionLabel, setGuardedActionLabel] = useState<string | null>(null);
  const guardedActionRef = useRef<(() => void | Promise<void>) | null>(null);
  const guardedActionOpenerRef = useRef<HTMLElement | null>(null);
  const sheetLoadRequestRef = useRef(0);

  const orderedColumns = useMemo(() => getFixedFeedbackColumns(selectedForm), [selectedForm]);
  const sheetGridHeaders = useMemo(() => [
    'Row',
    'Author',
    ...orderedColumns.map(column => column.name),
  ], [orderedColumns]);
  const hasNewRowDraft = useMemo(
    () => Object.values(newRowDraft).some(value => value.trim().length > 0),
    [newRowDraft],
  );
  const hasUnsavedRowChanges = dirtyRowIds.size > 0 || hasNewRowDraft;

  useEffect(() => {
    if (!hasUnsavedRowChanges) return;

    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warnBeforeUnload);
    return () => window.removeEventListener('beforeunload', warnBeforeUnload);
  }, [hasUnsavedRowChanges]);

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
    const requestId = ++sheetLoadRequestRef.current;
    if (!selectedFormId) {
      setSelectedForm(null);
      setRows([]);
      setLoadingSheet(false);
      return;
    }

    setLoadingSheet(true);
    setError(null);
    try {
      const loadedForm = await getFeedbackForm(selectedFormId);
      const form = await ensureFixedFeedbackColumns(loadedForm);
      const rowResponse = await listFeedbackFormRows(selectedFormId, {
        page: 1,
        size: FEEDBACK_FORM_ROW_PAGE_SIZE,
        jobId: activeJobId || undefined,
      });
      if (requestId !== sheetLoadRequestRef.current) return;
      setSelectedForm(form);
      setRows(rowResponse.items);
      setRowSaveErrors({});
      setFormDraft(createFormDraft(form));
    } catch (loadError) {
      if (requestId === sheetLoadRequestRef.current) setError(loadError);
    } finally {
      if (requestId === sheetLoadRequestRef.current) setLoadingSheet(false);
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
    const nextContext = `${selectedForm?.formId ?? 'none'}:${orderedColumns.map(column => column.columnId).join(',')}`;
    const contextChanged = rowDraftContextRef.current !== nextContext;
    rowDraftContextRef.current = nextContext;

    setRowValueDrafts(previous => Object.fromEntries(
      rows.map(row => [
        row.rowId,
        !contextChanged && dirtyRowIdsRef.current.has(row.rowId) && previous[row.rowId]
          ? previous[row.rowId]
          : createRowDraft(orderedColumns, row),
      ]),
    ));
    setDirtyRowIds(previous => contextChanged
      ? new Set()
      : new Set([...previous].filter(rowId => rows.some(row => row.rowId === rowId))));
    if (contextChanged) {
      setNewRowDraft(createRowDraft(orderedColumns, null));
      setActiveCell(null);
    }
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
    setRowSaveErrors(prev => {
      if (!prev[row.rowId]) return prev;
      const next = { ...prev };
      delete next[row.rowId];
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
      const createdForm = await createFeedbackForm({
        name,
        description: newFormDraft.description.trim() || null,
      });
      const form = await ensureFixedFeedbackColumns(createdForm);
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
      const updatedForm = await updateFeedbackForm(selectedForm.formId, {
        name,
        description: formDraft.description.trim() || null,
      });
      const form = await ensureFixedFeedbackColumns(updatedForm);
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
      const createdRow = await createFeedbackFormRow(selectedForm.formId, { jobId, values });
      setRows(previous => [...previous, createdRow]);
      setNewRowDraft(createRowDraft(orderedColumns, null));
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
      const message = '필수 column 값을 입력하세요.';
      setRowSaveErrors(prev => ({ ...prev, [row.rowId]: message }));
      setError(new Error(message));
      return;
    }

    const values = getAllRowValues(orderedColumns, draft);
    if (Object.keys(getNonEmptyRowValues(orderedColumns, values)).length === 0) {
      const message = '저장할 값을 하나 이상 입력하세요.';
      setRowSaveErrors(prev => ({ ...prev, [row.rowId]: message }));
      setError(new Error(message));
      return;
    }

    setPendingAction(`save-row:${row.rowId}`);
    setError(null);
    try {
      const savedRow = await updateFeedbackFormRow(selectedForm.formId, row.rowId, { values });
      setRows(previous => previous.map(item => item.rowId === savedRow.rowId ? savedRow : item));
      setRowValueDrafts(previous => ({
        ...previous,
        [savedRow.rowId]: createRowDraft(orderedColumns, savedRow),
      }));
      setDirtyRowIds(prev => {
        const next = new Set(prev);
        next.delete(row.rowId);
        return next;
      });
      setRowSaveErrors(prev => {
        if (!prev[row.rowId]) return prev;
        const next = { ...prev };
        delete next[row.rowId];
        return next;
      });
    } catch (actionError) {
      setRowSaveErrors(prev => ({
        ...prev,
        [row.rowId]: getErrorMessage(actionError, '이 row를 저장하지 못했습니다.'),
      }));
      setError(actionError);
    } finally {
      setPendingAction(null);
    }
  };

  const restoreGuardedActionFocus = useCallback(() => {
    const opener = guardedActionOpenerRef.current;
    guardedActionOpenerRef.current = null;
    queueMicrotask(() => {
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    });
  }, []);

  const closeGuardedAction = useCallback((restoreFocus = true) => {
    guardedActionRef.current = null;
    setGuardedActionLabel(null);
    if (restoreFocus) restoreGuardedActionFocus();
    else guardedActionOpenerRef.current = null;
  }, [restoreGuardedActionFocus]);

  const requestGuardedAction = useCallback((label: string, action: () => void | Promise<void>) => {
    if (!hasUnsavedRowChanges) {
      void action();
      return;
    }

    guardedActionOpenerRef.current = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    guardedActionRef.current = action;
    setGuardedActionLabel(label);
  }, [hasUnsavedRowChanges]);

  const continueGuardedAction = useCallback(async () => {
    const action = guardedActionRef.current;
    closeGuardedAction(false);
    await action?.();
  }, [closeGuardedAction]);

  const discardUnsavedRowsAndContinue = useCallback(async () => {
    setRowValueDrafts(Object.fromEntries(
      rows.map(row => [row.rowId, createRowDraft(orderedColumns, row)]),
    ));
    setDirtyRowIds(new Set());
    setNewRowDraft(createRowDraft(orderedColumns, null));
    setActiveCell(null);
    await continueGuardedAction();
  }, [continueGuardedAction, orderedColumns, rows]);

  const saveUnsavedRowsAndContinue = useCallback(async () => {
    if (!selectedForm) return;

    const dirtyRows = rows.filter(row => dirtyRowIds.has(row.rowId) && canEditFeedbackRow(row, user));
    const invalidDirtyRow = dirtyRows.find(row => {
      const draft = rowValueDrafts[row.rowId] ?? createRowDraft(orderedColumns, row);
      return !hasRequiredRowValues(orderedColumns, draft)
        || Object.keys(getNonEmptyRowValues(orderedColumns, draft)).length === 0;
    });
    if (invalidDirtyRow) {
      const message = `Row ${invalidDirtyRow.rowId}의 필수 값을 확인하세요.`;
      setRowSaveErrors(prev => ({ ...prev, [invalidDirtyRow.rowId]: message }));
      setError(new Error(message));
      closeGuardedAction();
      return;
    }
    if (hasNewRowDraft && (!activeJobId || !hasRequiredRowValues(orderedColumns, newRowDraft))) {
      setError(new Error('새 row의 Job ID와 필수 값을 확인하세요.'));
      closeGuardedAction();
      return;
    }

    setPendingAction('save-dirty-rows');
    setError(null);
    try {
      for (const row of dirtyRows) {
        const draft = rowValueDrafts[row.rowId] ?? createRowDraft(orderedColumns, row);
        try {
          await updateFeedbackFormRow(selectedForm.formId, row.rowId, {
            values: getAllRowValues(orderedColumns, draft),
          });
        } catch (rowError) {
          setRowSaveErrors(prev => ({
            ...prev,
            [row.rowId]: getErrorMessage(rowError, '이 row를 저장하지 못했습니다.'),
          }));
          throw rowError;
        }
      }
      if (hasNewRowDraft) {
        await createFeedbackFormRow(selectedForm.formId, {
          jobId: activeJobId,
          values: getAllRowValues(orderedColumns, newRowDraft),
        });
      }
      setDirtyRowIds(new Set());
      setNewRowDraft(createRowDraft(orderedColumns, null));
      await continueGuardedAction();
    } catch (actionError) {
      setError(actionError);
      closeGuardedAction();
    } finally {
      setPendingAction(null);
    }
  }, [
    activeJobId,
    closeGuardedAction,
    continueGuardedAction,
    dirtyRowIds,
    hasNewRowDraft,
    newRowDraft,
    orderedColumns,
    rowValueDrafts,
    rows,
    selectedForm,
    user,
  ]);

  const removeRow = async (row: FeedbackFormRow) => {
    if (!selectedForm || !canEditFeedbackRow(row, user)) return;
    if (!window.confirm('Delete this feedback row?')) return;

    setPendingAction(`delete-row:${row.rowId}`);
    setError(null);
    try {
      await deleteFeedbackFormRow(selectedForm.formId, row.rowId);
      setRows(previous => previous.filter(item => item.rowId !== row.rowId));
      setRowValueDrafts(previous => {
        const next = { ...previous };
        delete next[row.rowId];
        return next;
      });
      setDirtyRowIds(prev => {
        const next = new Set(prev);
        next.delete(row.rowId);
        return next;
      });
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
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => requestGuardedAction('워크벤치로 이동', () => router.push('/simulation2'))}
              >
                <ArrowLeft className="h-4 w-4" />
                워크벤치
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => requestGuardedAction('시트 새로고침', refreshAll)}
            >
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
                    onClick={() => requestGuardedAction(
                      `"${form.name}" 시트로 전환`,
                      () => setSelectedFormId(form.formId),
                    )}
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
                  onClick={() => requestGuardedAction('새 시트 생성', createForm)}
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
                    {hasUnsavedRowChanges && (
                      <Badge className="bg-amber-100 text-amber-900 hover:bg-amber-100" role="status">
                        {dirtyRowIds.size + (hasNewRowDraft ? 1 : 0)} unsaved
                      </Badge>
                    )}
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
                  onClick={() => requestGuardedAction('Job 필터 변경', () => {
                    setActiveJobId(jobIdInput.trim());
                    setActiveCell(null);
                  })}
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
                      onClick={() => requestGuardedAction('현재 시트 삭제', removeForm)}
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
                <p className="border-b border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600 lg:hidden">
                  표 영역을 좌우로 스크롤해 모든 column과 저장 작업을 확인할 수 있습니다.
                </p>
                <div
                  aria-label="Feedback rows spreadsheet"
                  className="overflow-auto overscroll-contain [scrollbar-gutter:stable] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-600"
                  role="region"
                  tabIndex={0}
                >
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
                        const rowSaveError = rowSaveErrors[row.rowId];
                        const rowSaveErrorId = `feedback-row-${row.rowId}-save-error`;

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
                                      aria-label={`${cellLabel} ${column.name}`}
                                      aria-describedby={rowSaveError ? rowSaveErrorId : undefined}
                                      aria-invalid={rowSaveError ? true : undefined}
                                      name={`feedback-row-${row.rowId}-${column.columnId}`}
                                      value={cellValue}
                                      onFocus={() => setActiveCell({ label: cellLabel, value: cellValue, editable: true })}
                                      onChange={(event) => updateExistingRowDraftValue(row, column, event.target.value, cellLabel)}
                                      className="h-9 rounded-none border-0 bg-transparent px-2 text-xs shadow-none focus-visible:bg-white focus-visible:ring-1 focus-visible:ring-emerald-600 [@media(pointer:coarse)]:h-11"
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
                                <div className="flex flex-col items-end gap-1">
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
                                  {rowSaveError && (
                                    <p id={rowSaveErrorId} className="max-w-48 text-left text-[11px] text-destructive" role="alert">
                                      {rowSaveError}
                                    </p>
                                  )}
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
                                aria-label={`${cellLabel} ${column.name} 새 row`}
                                name={`feedback-new-row-${column.columnId}`}
                                value={cellValue}
                                onFocus={() => setActiveCell({ label: cellLabel, value: cellValue, editable: true })}
                                onChange={(event) => {
                                  updateNewRowDraftValue(column.columnId, event.target.value);
                                  setActiveCell({ label: cellLabel, value: event.target.value, editable: true });
                                }}
                                className="h-9 rounded-none border-0 bg-transparent px-2 text-xs shadow-none focus-visible:bg-white focus-visible:ring-1 focus-visible:ring-emerald-600 [@media(pointer:coarse)]:h-11"
                              />
                            </TableCell>
                          );
                        })}
                        <TableCell className="h-9 border border-slate-300 px-2 py-1 text-right">
                          <Button
                            type="button"
                            size="sm"
                            className="h-7 px-2 text-xs"
                            disabled={pendingAction === 'save-row' || !activeJobId || orderedColumns.length !== FIXED_FEEDBACK_COLUMNS.length}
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
                    <h3 className="text-sm font-semibold text-slate-800">고정 feedback columns</h3>
                  </div>
                  <div className="overflow-x-auto">
                    <Table className="min-w-[640px] border-collapse text-xs">
                      <TableHeader className="[&_tr]:border-0">
                        <TableRow className="border-0 bg-slate-100 hover:bg-slate-100">
                          <TableHead className="w-20 border border-slate-300 px-2 py-1 text-slate-600">Order</TableHead>
                          <TableHead className="min-w-40 border border-slate-300 px-2 py-1 text-slate-600">Name</TableHead>
                          <TableHead className="w-28 border border-slate-300 px-2 py-1 text-slate-600">Type</TableHead>
                          <TableHead className="min-w-72 border border-slate-300 px-2 py-1 text-slate-600">Description</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {FIXED_FEEDBACK_COLUMNS.map(column => (
                          <TableRow key={column.name} className="border-0 hover:bg-white">
                            <TableCell className="border border-slate-300 bg-white px-2 py-1 font-mono">{column.displayOrder}</TableCell>
                            <TableCell className="border border-slate-300 bg-white px-2 py-1 font-medium">{column.name}</TableCell>
                            <TableCell className="border border-slate-300 bg-white px-2 py-1">{column.dataType}</TableCell>
                            <TableCell className="border border-slate-300 bg-white px-2 py-1 text-slate-600">{column.description}</TableCell>
                          </TableRow>
                        ))}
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
      <AlertDialog
        open={!!guardedActionLabel}
        onOpenChange={(open) => {
          if (!open && pendingAction !== 'save-dirty-rows') closeGuardedAction();
        }}
      >
        <AlertDialogContent
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            restoreGuardedActionFocus();
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>저장하지 않은 row 편집이 있습니다</AlertDialogTitle>
            <AlertDialogDescription>
              {guardedActionLabel} 전에 변경 내용을 저장하거나 버릴지 선택하세요. 취소하면 현재 셀과 입력값을 그대로 유지합니다.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950" role="status">
            기존 row {dirtyRowIds.size}개{hasNewRowDraft ? ', 새 row 1개' : ''}가 저장되지 않았습니다.
          </div>
          <AlertDialogFooter className="sm:flex-wrap">
            <AlertDialogCancel className="[@media(pointer:coarse)]:min-h-11" disabled={pendingAction === 'save-dirty-rows'}>
              계속 편집
            </AlertDialogCancel>
            <Button
              type="button"
              variant="outline"
              className="[@media(pointer:coarse)]:min-h-11"
              disabled={pendingAction === 'save-dirty-rows'}
              onClick={() => void discardUnsavedRowsAndContinue()}
            >
              변경 버리기
            </Button>
            <AlertDialogAction
              className="[@media(pointer:coarse)]:min-h-11"
              disabled={pendingAction === 'save-dirty-rows'}
              onClick={(event) => {
                event.preventDefault();
                void saveUnsavedRowsAndContinue();
              }}
            >
              {pendingAction === 'save-dirty-rows' && <Loader2 className="mr-2 h-4 w-4 animate-spin motion-reduce:animate-none" />}
              저장 후 계속
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  );
}
