'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  ClipboardList,
  FileSpreadsheet,
  ListChecks,
  Loader2,
  PencilLine,
  Plus,
  RefreshCw,
  Save,
  Send,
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
import { Textarea } from '@/components/ui/textarea';
import {
  canUseFeedbackFeature,
  createFeedbackForm,
  createFeedbackFormColumn,
  createFeedbackFormRow,
  deleteFeedbackForm,
  deleteFeedbackFormColumn,
  deleteFeedbackFormRow,
  getFeedbackForm,
  listAllFeedbackFormRows,
  listAllFeedbackForms,
  updateFeedbackForm,
  updateFeedbackFormColumn,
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

type FeedbackSheetMode = 'experimenter' | 'manager';

interface FeedbackSheetPageProps {
  user: FeedbackSheetUser;
  initialJobId: string | null;
  embedded?: boolean;
  mode?: FeedbackSheetMode;
}

interface FeedbackFormDraft {
  name: string;
  description: string;
}

interface FixedFeedbackColumnSpec {
  name: string;
  dataType: FeedbackColumnDataType;
  description: string;
  isRequired: boolean;
  displayOrder: number;
}

/** 컬럼이 없는 새 시트에만 시딩하는 기본 질문. 표시 범위를 제한하는 allowlist 가 아니다. */
const DEFAULT_FEEDBACK_COLUMNS: FixedFeedbackColumnSpec[] = [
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

/**
 * 시트에 표시할 컬럼 목록. 백엔드가 반환한 컬럼을 모두 `displayOrder` 순서로 사용한다.
 *
 * 고정 이름 allowlist 로 걸러내면 백엔드나 다른 클라이언트가 추가한 컬럼이 화면에서 사라지고,
 * 그 컬럼이 `isRequired` 이면 값을 보내지 못해 row 저장이 항상 400 으로 실패한다.
 * 정렬은 `displayOrder` → `name` → `columnId` 로 안정화한다(동일 order 대비).
 */
function getOrderedFeedbackColumns(form: FeedbackForm | null): FeedbackFormColumn[] {
  return [...(form?.columns ?? [])].sort((left, right) => (
    left.displayOrder - right.displayOrder
    || left.name.localeCompare(right.name)
    || left.columnId.localeCompare(right.columnId)
  ));
}

/**
 * 컬럼이 하나도 없는 새 시트에만 기본 질문 5개를 만들어준다.
 *
 * 이미 컬럼이 있는 시트에는 개입하지 않는다. 과거에는 누락된 고정 컬럼을 매 로드마다
 * 다시 만들어, 관리자가 지운 컬럼이 되살아나고 커스텀 컬럼 구성이 불가능했다.
 */
async function seedDefaultFeedbackColumns(form: FeedbackForm): Promise<FeedbackForm> {
  if (form.columns.length > 0) return form;

  let currentForm = form;
  for (const spec of DEFAULT_FEEDBACK_COLUMNS) {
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

const FEEDBACK_COLUMN_DATA_TYPES: FeedbackColumnDataType[] = ['text', 'number', 'boolean', 'datetime', 'json'];

interface FeedbackColumnDraft {
  name: string;
  dataType: FeedbackColumnDataType;
  isRequired: boolean;
  displayOrder: number;
}

function createNewColumnDraft(): FeedbackColumnDraft {
  return { name: '', dataType: 'text', isRequired: false, displayOrder: 0 };
}

function createColumnDrafts(columns: FeedbackFormColumn[]): Record<string, FeedbackColumnDraft> {
  return Object.fromEntries(columns.map(column => [column.columnId, {
    name: column.name,
    dataType: column.dataType,
    isRequired: column.isRequired,
    displayOrder: column.displayOrder,
  }]));
}

function createDefaultFeedbackFormName(forms: FeedbackForm[]): string {
  const baseName = 'PFM feedback sheet';
  const existingNames = new Set(forms.map(form => form.name.trim()));
  if (!existingNames.has(baseName)) return baseName;

  let index = forms.length + 1;
  while (existingNames.has(`${baseName} ${index}`)) {
    index += 1;
  }

  return `${baseName} ${index}`;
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

function stopFeedbackTextareaEnterPropagation(event: React.KeyboardEvent<HTMLTextAreaElement>): void {
  if (event.key === 'Enter') {
    event.stopPropagation();
  }
}

function resizeFeedbackTextarea(textarea: HTMLTextAreaElement | null): void {
  if (!textarea) return;

  textarea.style.height = 'auto';
  textarea.style.height = `${textarea.scrollHeight}px`;
}

interface FeedbackTextareaInputProps {
  ariaDescribedBy?: string;
  ariaInvalid?: boolean;
  ariaLabel: string;
  className: string;
  disabled?: boolean;
  id: string;
  name: string;
  onValueChange: (value: string) => void;
  placeholder: string;
  value: string;
}

function FeedbackTextareaInput({
  ariaDescribedBy,
  ariaInvalid,
  ariaLabel,
  className,
  disabled,
  id,
  name,
  onValueChange,
  placeholder,
  value,
}: FeedbackTextareaInputProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    resizeFeedbackTextarea(textareaRef.current);
  }, [value]);

  return (
    <Textarea
      ref={textareaRef}
      aria-describedby={ariaDescribedBy}
      aria-invalid={ariaInvalid ? true : undefined}
      aria-label={ariaLabel}
      disabled={disabled}
      id={id}
      name={name}
      value={value}
      placeholder={placeholder}
      onChange={(event) => {
        onValueChange(event.target.value);
        resizeFeedbackTextarea(event.currentTarget);
      }}
      onKeyDown={stopFeedbackTextareaEnterPropagation}
      rows={1}
      className={cn('min-h-11 resize-none overflow-hidden rounded-none leading-6', className)}
    />
  );
}

function canEditFeedbackRow(row: FeedbackFormRow, user: FeedbackSheetUser): boolean {
  return canUseFeedbackFeature(user.role) && row.authorUserId === user.userId;
}

/**
 * FeedbackSheetPage renders fixed feedback columns as a form-like response flow.
 */
export function FeedbackSheetPage({
  user,
  initialJobId,
  embedded = false,
  mode = 'manager',
}: FeedbackSheetPageProps) {
  const router = useRouter();
  const canUseFeedback = canUseFeedbackFeature(user.role);
  const isExperimenterMode = mode === 'experimenter';

  const [forms, setForms] = useState<FeedbackForm[]>([]);
  const [selectedFormId, setSelectedFormId] = useState<string | null>(null);
  const [selectedForm, setSelectedForm] = useState<FeedbackForm | null>(null);
  const [rows, setRows] = useState<FeedbackFormRow[]>([]);
  const [activeJobId, setActiveJobId] = useState(initialJobId?.trim() ?? '');
  const [formDraft, setFormDraft] = useState<FeedbackFormDraft>(() => createFormDraft(null));
  const [columnDrafts, setColumnDrafts] = useState<Record<string, FeedbackColumnDraft>>({});
  const [newColumnDraft, setNewColumnDraft] = useState<FeedbackColumnDraft>(() => createNewColumnDraft());
  const [isColumnEditorOpen, setIsColumnEditorOpen] = useState(false);
  const [newRowDraft, setNewRowDraft] = useState<Record<string, string>>({});
  const [rowValueDrafts, setRowValueDrafts] = useState<Record<string, Record<string, string>>>({});
  const [dirtyRowIds, setDirtyRowIds] = useState<Set<string>>(() => new Set());
  const [rowSaveErrors, setRowSaveErrors] = useState<Record<string, string>>({});
  const dirtyRowIdsRef = useRef(dirtyRowIds);
  dirtyRowIdsRef.current = dirtyRowIds;
  const rowDraftContextRef = useRef('');
  const [loadingForms, setLoadingForms] = useState(false);
  const [loadingSheet, setLoadingSheet] = useState(false);
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const pendingActionRef = useRef<string | null>(null);
  const [error, setError] = useState<unknown | null>(null);
  const [guardedActionLabel, setGuardedActionLabel] = useState<string | null>(null);
  const guardedActionRef = useRef<(() => void | Promise<void>) | null>(null);
  const guardedActionOpenerRef = useRef<HTMLElement | null>(null);
  const sheetLoadRequestRef = useRef(0);

  const beginPendingAction = useCallback((action: string): boolean => {
    if (pendingActionRef.current !== null) return false;

    pendingActionRef.current = action;
    setPendingAction(action);
    return true;
  }, []);

  const finishPendingAction = useCallback((action: string): void => {
    if (pendingActionRef.current !== action) return;

    pendingActionRef.current = null;
    setPendingAction(null);
  }, []);

  const orderedColumns = useMemo(() => getOrderedFeedbackColumns(selectedForm), [selectedForm]);

  // 컬럼 편집 draft 는 서버가 반환한 컬럼 구성이 바뀔 때마다 다시 맞춘다.
  useEffect(() => {
    setColumnDrafts(createColumnDrafts(orderedColumns));
  }, [orderedColumns]);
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
      const loadedForms = await listAllFeedbackForms();
      setForms(loadedForms);
      setSelectedFormId(current => {
        if (current && loadedForms.some(form => form.formId === current)) return current;
        return isExperimenterMode ? null : loadedForms[0]?.formId ?? null;
      });
    } catch (loadError) {
      setError(loadError);
    } finally {
      setLoadingForms(false);
    }
  }, [isExperimenterMode]);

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
      const form = isExperimenterMode
        ? loadedForm
        : await seedDefaultFeedbackColumns(loadedForm);
      const loadedRows = await listAllFeedbackFormRows(selectedFormId, {
        jobId: activeJobId || undefined,
      });
      if (requestId !== sheetLoadRequestRef.current) return;
      setSelectedForm(form);
      setRows(loadedRows);
      setRowSaveErrors({});
      setFormDraft(createFormDraft(form));
    } catch (loadError) {
      if (requestId === sheetLoadRequestRef.current) setError(loadError);
    } finally {
      if (requestId === sheetLoadRequestRef.current) setLoadingSheet(false);
    }
  }, [activeJobId, isExperimenterMode, selectedFormId]);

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
    if (isExperimenterMode) setSelectedFormId(null);
  }, [initialJobId, isExperimenterMode]);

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
  }, [orderedColumns]);

  const createForm = async () => {
    const action = 'create-form';
    if (!beginPendingAction(action)) return;
    setError(null);
    try {
      const createdForm = await createFeedbackForm({
        name: createDefaultFeedbackFormName(forms),
        description: null,
      });
      const form = await seedDefaultFeedbackColumns(createdForm);
      setSelectedFormId(form.formId);
      setSelectedForm(form);
      setFormDraft(createFormDraft(form));
      await loadForms();
    } catch (actionError) {
      setError(actionError);
    } finally {
      finishPendingAction(action);
    }
  };

  const saveForm = async () => {
    if (!selectedForm) return;
    const name = formDraft.name.trim();
    if (!name) {
      setError(new Error('Sheet 이름을 입력하세요.'));
      return;
    }

    const action = 'save-form';
    if (!beginPendingAction(action)) return;
    setError(null);
    try {
      const updatedForm = await updateFeedbackForm(selectedForm.formId, {
        name,
        description: formDraft.description.trim() || null,
      });
      const form = await seedDefaultFeedbackColumns(updatedForm);
      setSelectedForm(form);
      setFormDraft(createFormDraft(form));
      await loadForms();
    } catch (actionError) {
      setError(actionError);
    } finally {
      finishPendingAction(action);
    }
  };

  // ---------- Column management (manager mode) ----------
  const addColumn = async () => {
    if (!selectedForm) return;
    const name = newColumnDraft.name.trim();
    if (!name) {
      setError(new Error('질문 이름을 입력하세요.'));
      return;
    }
    const isDuplicateName = orderedColumns.some(
      column => getColumnNameKey(column.name) === getColumnNameKey(name),
    );
    if (isDuplicateName) {
      setError(new Error(`이미 "${name}" 질문이 있습니다.`));
      return;
    }

    const action = 'add-column';
    if (!beginPendingAction(action)) return;
    setError(null);
    try {
      // displayOrder 는 기존 최대값 뒤에 배치해 새 질문이 항상 마지막에 오게 한다.
      const nextDisplayOrder = orderedColumns.reduce(
        (max, column) => Math.max(max, column.displayOrder),
        0,
      ) + 10;
      const form = await createFeedbackFormColumn(selectedForm.formId, {
        name,
        dataType: newColumnDraft.dataType,
        isRequired: newColumnDraft.isRequired,
        displayOrder: nextDisplayOrder,
      });
      setSelectedForm(form);
      setNewColumnDraft(createNewColumnDraft());
    } catch (actionError) {
      setError(actionError);
    } finally {
      finishPendingAction(action);
    }
  };

  const saveColumn = async (column: FeedbackFormColumn) => {
    if (!selectedForm) return;
    const draft = columnDrafts[column.columnId];
    if (!draft) return;
    const name = draft.name.trim();
    if (!name) {
      setError(new Error('질문 이름을 입력하세요.'));
      return;
    }

    const action = `save-column:${column.columnId}`;
    if (!beginPendingAction(action)) return;
    setError(null);
    try {
      const form = await updateFeedbackFormColumn(selectedForm.formId, column.columnId, {
        name,
        dataType: draft.dataType,
        isRequired: draft.isRequired,
        displayOrder: draft.displayOrder,
      });
      setSelectedForm(form);
    } catch (actionError) {
      setError(actionError);
    } finally {
      finishPendingAction(action);
    }
  };

  const removeColumn = async (column: FeedbackFormColumn) => {
    if (!selectedForm) return;

    const action = `delete-column:${column.columnId}`;
    if (!beginPendingAction(action)) return;
    setError(null);
    try {
      await deleteFeedbackFormColumn(selectedForm.formId, column.columnId);
      // 삭제 응답은 form 전체가 아니라 {formId, columnId, deleted} 이므로 상세를 다시 읽는다.
      const form = await getFeedbackForm(selectedForm.formId);
      setSelectedForm(form);
    } catch (actionError) {
      setError(actionError);
    } finally {
      finishPendingAction(action);
    }
  };

  const removeForm = async () => {
    if (!selectedForm) return;
    if (pendingActionRef.current !== null) return;
    if (!window.confirm(`Delete sheet "${selectedForm.name}"?`)) return;

    const action = 'delete-form';
    if (!beginPendingAction(action)) return;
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
      finishPendingAction(action);
    }
  };

  const saveNewRow = async () => {
    if (!selectedForm) return;
    const jobId = activeJobId.trim();
    if (!jobId) {
      setError(new Error('실험 컨텍스트가 필요합니다.'));
      return;
    }
    if (!hasRequiredRowValues(orderedColumns, newRowDraft)) {
      setError(new Error('필수 입력값을 입력하세요.'));
      return;
    }

    const values = getNonEmptyRowValues(orderedColumns, newRowDraft);
    if (Object.keys(values).length === 0) {
      setError(new Error('저장할 값을 하나 이상 입력하세요.'));
      return;
    }

    const action = 'save-row';
    if (!beginPendingAction(action)) return;
    setError(null);
    try {
      const createdRow = await createFeedbackFormRow(selectedForm.formId, { jobId, values });
      setRows(previous => [...previous, createdRow]);
      setNewRowDraft(createRowDraft(orderedColumns, null));
    } catch (actionError) {
      setError(actionError);
    } finally {
      finishPendingAction(action);
    }
  };

  const saveExistingRow = async (row: FeedbackFormRow) => {
    if (!selectedForm || !canEditFeedbackRow(row, user)) return;

    const draft = rowValueDrafts[row.rowId] ?? createRowDraft(orderedColumns, row);
    if (!hasRequiredRowValues(orderedColumns, draft)) {
      const message = '필수 입력값을 입력하세요.';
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

    const action = `save-row:${row.rowId}`;
    if (!beginPendingAction(action)) return;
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
        [row.rowId]: getErrorMessage(actionError, '이 응답을 저장하지 못했습니다.'),
      }));
      setError(actionError);
    } finally {
      finishPendingAction(action);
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
    if (pendingActionRef.current !== null) return;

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
    await continueGuardedAction();
  }, [continueGuardedAction, orderedColumns, rows]);

  const saveUnsavedRowsBeforeAction = useCallback(async (action: () => void | Promise<void>) => {
    if (!selectedForm) {
      await action();
      return;
    }

    const dirtyRows = rows.filter(row => dirtyRowIds.has(row.rowId) && canEditFeedbackRow(row, user));
    const invalidDirtyRow = dirtyRows.find(row => {
      const draft = rowValueDrafts[row.rowId] ?? createRowDraft(orderedColumns, row);
      return !hasRequiredRowValues(orderedColumns, draft)
        || Object.keys(getNonEmptyRowValues(orderedColumns, draft)).length === 0;
    });
    if (invalidDirtyRow) {
      const message = '수정 중인 응답의 필수 값을 확인하세요.';
      setRowSaveErrors(prev => ({ ...prev, [invalidDirtyRow.rowId]: message }));
      setError(new Error(message));
      closeGuardedAction();
      return;
    }
    if (hasNewRowDraft && (!activeJobId || !hasRequiredRowValues(orderedColumns, newRowDraft))) {
      setError(new Error('새 응답의 실험 컨텍스트와 필수 값을 확인하세요.'));
      closeGuardedAction();
      return;
    }

    const pendingActionKey = 'save-dirty-rows';
    if (!beginPendingAction(pendingActionKey)) return;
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
            [row.rowId]: getErrorMessage(rowError, '이 응답을 저장하지 못했습니다.'),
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
      finishPendingAction(pendingActionKey);
      await action();
    } catch (actionError) {
      setError(actionError);
      closeGuardedAction();
    } finally {
      finishPendingAction(pendingActionKey);
    }
  }, [
    activeJobId,
    beginPendingAction,
    closeGuardedAction,
    dirtyRowIds,
    hasNewRowDraft,
    newRowDraft,
    orderedColumns,
    rowValueDrafts,
    rows,
    selectedForm,
    finishPendingAction,
    user,
  ]);

  const saveUnsavedRowsAndContinue = useCallback(async () => {
    await saveUnsavedRowsBeforeAction(continueGuardedAction);
  }, [continueGuardedAction, saveUnsavedRowsBeforeAction]);

  const switchFeedbackForm = useCallback((formId: string) => {
    if (formId === selectedFormId || pendingActionRef.current !== null) return;

    const switchForm = () => setSelectedFormId(formId);
    if (!hasUnsavedRowChanges) {
      switchForm();
      return;
    }

    void saveUnsavedRowsBeforeAction(switchForm);
  }, [hasUnsavedRowChanges, saveUnsavedRowsBeforeAction, selectedFormId]);

  const removeRow = async (row: FeedbackFormRow) => {
    if (!selectedForm || !canEditFeedbackRow(row, user)) return;
    if (pendingActionRef.current !== null) return;
    if (!window.confirm('이 응답을 삭제할까요?')) return;

    const action = `delete-row:${row.rowId}`;
    if (!beginPendingAction(action)) return;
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
      finishPendingAction(action);
    }
  };

  const renderFeedbackInput = ({
    column,
    cellLabel,
    cellValue,
    describedBy,
    id,
    invalid,
    name,
    onChange,
    suffix,
  }: {
    column: FeedbackFormColumn;
    cellLabel: string;
    cellValue: string;
    describedBy?: string;
    id: string;
    invalid?: boolean;
    name: string;
    onChange: (value: string) => void;
    suffix?: string;
  }) => {
    const ariaLabel = `${cellLabel} ${column.name}${suffix ? ` ${suffix}` : ''}`;
    const placeholder = column.description?.trim() || `${column.name} 입력`;
    const inputClassName = 'border-0 border-b border-[var(--pfm-border,#d9e2ec)] bg-transparent px-0 text-sm shadow-none outline-none ring-0 ring-offset-0 focus:border-[var(--pfm-primary,#07539a)] focus:outline-none focus:ring-0 focus:ring-offset-0 focus-visible:border-[var(--pfm-primary,#07539a)] focus-visible:outline-none focus-visible:ring-0 focus-visible:ring-offset-0 focus-visible:shadow-none disabled:cursor-not-allowed disabled:opacity-70';

    return (
      <FeedbackTextareaInput
        ariaDescribedBy={describedBy}
        ariaInvalid={invalid}
        ariaLabel={ariaLabel}
        className={inputClassName}
        disabled={!!pendingAction}
        id={id}
        name={name}
        onValueChange={onChange}
        placeholder={placeholder}
        value={cellValue}
      />
    );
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
    <main className={embedded ? 'min-h-0 bg-transparent p-0' : 'min-h-screen bg-[var(--pfm-surface-subtle,#f7f9fc)] px-3 py-6 sm:px-5 lg:px-7'}>
      <div className={embedded ? 'flex flex-col gap-5' : 'mx-auto flex max-w-6xl flex-col gap-5'}>
        <header className="overflow-hidden rounded-[var(--pfm-radius-panel,12px)] border border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] shadow-sm">
          <div className="h-2 bg-[linear-gradient(90deg,var(--pfm-primary,#07539a),#0f766e)]" />
          <div className="flex flex-col gap-4 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="flex h-10 w-10 items-center justify-center rounded-[var(--pfm-radius-control,8px)] bg-[var(--pfm-primary-soft,#e7f1fb)] text-[var(--pfm-primary,#07539a)]">
                  <ClipboardList className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h1 className="text-xl font-semibold tracking-tight text-[var(--pfm-text,#132238)]">
                    {isExperimenterMode ? '실험 피드백' : 'Feedback Sheet'}
                  </h1>
                  <p className="mt-1 truncate text-xs text-[var(--pfm-text-muted,#5d6b7c)]">
                    {isExperimenterMode
                      ? '피드백 시트를 선택하면 현재 실험 컨텍스트로 응답이 저장됩니다.'
                      : '시트 양식과 고정 질문을 관리합니다.'}
                  </p>
                </div>
                <Badge variant="outline" className="border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface-subtle,#f7f9fc)] text-[var(--pfm-text-muted,#5d6b7c)]">
                  {user.role}
                </Badge>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {!embedded && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-9 rounded-[var(--pfm-radius-control,8px)] border-[var(--pfm-border,#d9e2ec)] text-xs [@media(pointer:coarse)]:h-11"
                  disabled={!!pendingAction}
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
                className="h-9 rounded-[var(--pfm-radius-control,8px)] border-[var(--pfm-border,#d9e2ec)] text-xs [@media(pointer:coarse)]:h-11"
                disabled={!!pendingAction}
                onClick={() => requestGuardedAction('시트 새로고침', refreshAll)}
              >
                {loadingForms || loadingSheet ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /> : <RefreshCw className="h-4 w-4" />}
                새로고침
              </Button>
            </div>
          </div>
        </header>

        {error !== null && (
          <ApiErrorNotice error={error} showDetails audience="admin" />
        )}

        {isExperimenterMode && !activeJobId && (
          <Alert>
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>연결된 실험 컨텍스트가 없습니다</AlertTitle>
            <AlertDescription>
              워크벤치에서 종료된 실험의 피드백 시트를 열면 응답 저장 컨텍스트가 자동으로 연결됩니다.
            </AlertDescription>
          </Alert>
        )}

        <div className="grid gap-5 lg:grid-cols-[280px_minmax(0,1fr)]">
          <section className="h-fit overflow-hidden rounded-[var(--pfm-radius-panel,12px)] border border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] shadow-sm">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--pfm-border,#d9e2ec)] px-4 py-3">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="h-4 w-4 text-[var(--pfm-primary,#07539a)]" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-[var(--pfm-text,#132238)]">
                  {isExperimenterMode ? '피드백 시트 선택' : 'Sheets'}
                </h2>
              </div>
              {loadingForms && <Loader2 className="h-4 w-4 animate-spin text-[var(--pfm-text-muted,#5d6b7c)] motion-reduce:animate-none" />}
            </div>
            <div className="max-h-[420px] space-y-2 overflow-y-auto p-2">
              {forms.length === 0 && !loadingForms ? (
                <p className="px-3 py-4 text-xs text-[var(--pfm-text-muted,#5d6b7c)]">생성된 sheet가 없습니다.</p>
              ) : (
                forms.map((form, index) => (
                  <button
                    key={form.formId}
                    type="button"
                    disabled={!!pendingAction}
                    className={cn(
                      'grid w-full grid-cols-[32px_minmax(0,1fr)] overflow-hidden rounded-[var(--pfm-radius-control,8px)] border text-left text-xs transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pfm-primary,#07539a)]',
                      selectedFormId === form.formId
                        ? 'border-[var(--pfm-primary,#07539a)] bg-[var(--pfm-primary-soft,#e7f1fb)] text-[var(--pfm-primary-strong,#053f76)] shadow-sm'
                        : 'border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] text-[var(--pfm-text,#132238)] hover:bg-[var(--pfm-surface-subtle,#f7f9fc)]',
                      pendingAction && 'cursor-wait opacity-70',
                    )}
                    onClick={() => switchFeedbackForm(form.formId)}
                  >
                    <span className="flex items-center justify-center border-r border-[var(--pfm-border,#d9e2ec)] font-mono text-[11px] text-[var(--pfm-text-muted,#5d6b7c)]">
                      {index + 1}
                    </span>
                    <span className="min-w-0 px-3 py-2.5">
                      <span className="block truncate font-semibold">{form.name}</span>
                      <span className="mt-0.5 block truncate text-[11px] text-[var(--pfm-text-muted,#5d6b7c)]">
                        {form.description || form.formId}
                      </span>
                    </span>
                  </button>
                ))
              )}
            </div>
            {!isExperimenterMode && (
              <div className="border-t border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] px-4 py-4">
                <Button
                  type="button"
                  size="sm"
                  className="h-9 w-full rounded-[var(--pfm-radius-control,8px)] bg-[var(--pfm-primary,#07539a)] text-xs font-semibold text-white hover:brightness-95 [@media(pointer:coarse)]:h-11"
                  disabled={!!pendingAction}
                  onClick={() => requestGuardedAction('새 시트 생성', createForm)}
                >
                  {pendingAction === 'create-form' ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /> : <Plus className="h-4 w-4" />}
                  Sheet 생성
                </Button>
              </div>
            )}
          </section>

          <div className="min-w-0 space-y-4">
            <section className="overflow-hidden rounded-[var(--pfm-radius-panel,12px)] border border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] shadow-sm">
              <div className="h-2 bg-[linear-gradient(90deg,var(--pfm-primary,#07539a),#0f766e)]" />
              <div className="flex flex-col gap-3 px-5 py-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0">
                  <div className="flex min-w-0 items-center gap-2">
                    <PencilLine className="h-4 w-4 shrink-0 text-[var(--pfm-primary,#07539a)]" aria-hidden="true" />
                    <h2 className="truncate text-xl font-semibold tracking-tight text-[var(--pfm-text,#132238)]">
                      {selectedForm?.name ?? 'Sheet 선택 필요'}
                    </h2>
                  </div>
                  <p className="mt-2 text-sm leading-6 text-[var(--pfm-text-muted,#5d6b7c)]">
                    {selectedForm?.description || (
                      isExperimenterMode
                        ? '선택한 시트의 질문지가 여기에 표시됩니다.'
                        : '선택한 sheet의 질문지가 여기에 표시됩니다.'
                    )}
                  </p>
                </div>
                {selectedForm && (
                  <div className="flex flex-wrap gap-2">
                    {hasUnsavedRowChanges && (
                      <Badge className="bg-amber-100 text-amber-900 hover:bg-amber-100" role="status">
                        {dirtyRowIds.size + (hasNewRowDraft ? 1 : 0)} unsaved
                      </Badge>
                    )}
                  </div>
                )}
              </div>

              {selectedForm && !isExperimenterMode && (
                <div className="space-y-3 border-t border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface-subtle,#f7f9fc)] px-5 py-4">
                  <div className="grid gap-3 lg:grid-cols-[minmax(160px,1fr)_minmax(220px,2fr)_auto]">
                    <div>
                      <Label htmlFor="selected-feedback-form-name" className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--pfm-text-muted,#5d6b7c)]">합금 조성</Label>
                      <Input
                        id="selected-feedback-form-name"
                        disabled={!!pendingAction}
                        value={formDraft.name}
                        onChange={(event) => setFormDraft(prev => ({ ...prev, name: event.target.value }))}
                        className="mt-1 h-9 rounded-[var(--pfm-radius-control,8px)] border-[var(--pfm-border,#d9e2ec)] bg-white text-xs"
                      />
                    </div>
                    <div>
                      <Label htmlFor="selected-feedback-form-description" className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--pfm-text-muted,#5d6b7c)]">실험 목적</Label>
                      <Input
                        id="selected-feedback-form-description"
                        disabled={!!pendingAction}
                        value={formDraft.description}
                        onChange={(event) => setFormDraft(prev => ({ ...prev, description: event.target.value }))}
                        className="mt-1 h-9 rounded-[var(--pfm-radius-control,8px)] border-[var(--pfm-border,#d9e2ec)] bg-white text-xs"
                      />
                    </div>
                    <div className="flex items-end gap-1">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-9 rounded-[var(--pfm-radius-control,8px)] border-[var(--pfm-border,#d9e2ec)] text-xs"
                        disabled={!!pendingAction}
                        onClick={() => void saveForm()}
                      >
                        {pendingAction === 'save-form' ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /> : <Save className="h-4 w-4" />}
                        저장
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-9 w-9 rounded-[var(--pfm-radius-control,8px)] text-destructive"
                        disabled={!!pendingAction}
                        title="Sheet 삭제"
                        onClick={() => requestGuardedAction('현재 시트 삭제', removeForm)}
                      >
                        {pendingAction === 'delete-form' ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /> : <Trash2 className="h-4 w-4" />}
                      </Button>
                    </div>
                  </div>

                  <div className="rounded-[var(--pfm-radius-control,8px)] border border-[var(--pfm-border,#d9e2ec)] bg-white">
                    <h3>
                      <button
                        type="button"
                        className="flex min-h-11 w-full items-center justify-between gap-2 px-3 py-2 text-left"
                        aria-expanded={isColumnEditorOpen}
                        aria-controls="feedback-column-editor"
                        onClick={() => setIsColumnEditorOpen(open => !open)}
                      >
                        <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--pfm-text,#132238)]">
                          <ListChecks className="h-3.5 w-3.5" aria-hidden="true" />
                          질문 항목 관리
                        </span>
                        <span className="text-[11px] text-[var(--pfm-text-muted,#5d6b7c)]">
                          {orderedColumns.length}개 항목
                        </span>
                      </button>
                    </h3>
                    {isColumnEditorOpen && (
                      <div id="feedback-column-editor" className="space-y-2 border-t border-[var(--pfm-border,#d9e2ec)] px-3 py-3">
                        {orderedColumns.length === 0 && (
                          <p className="text-xs text-[var(--pfm-text-muted,#5d6b7c)]">
                            질문 항목이 없습니다. 아래에서 첫 항목을 추가하세요.
                          </p>
                        )}
                        {orderedColumns.map((column) => {
                          const draft = columnDrafts[column.columnId];
                          if (!draft) return null;
                          const isSavingColumn = pendingAction === `save-column:${column.columnId}`;
                          const isDeletingColumn = pendingAction === `delete-column:${column.columnId}`;

                          return (
                            <div
                              key={column.columnId}
                              className="grid gap-2 rounded-[var(--pfm-radius-control,8px)] border border-[var(--pfm-border,#d9e2ec)] p-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto_auto_auto] sm:items-end"
                            >
                              <div>
                                <Label htmlFor={`feedback-column-name-${column.columnId}`} className="text-[11px] text-[var(--pfm-text-muted,#5d6b7c)]">질문</Label>
                                <Input
                                  id={`feedback-column-name-${column.columnId}`}
                                  disabled={!!pendingAction}
                                  value={draft.name}
                                  onChange={(event) => setColumnDrafts(prev => ({
                                    ...prev,
                                    [column.columnId]: { ...prev[column.columnId], name: event.target.value },
                                  }))}
                                  className="mt-1 h-9 rounded-[var(--pfm-radius-control,8px)] border-[var(--pfm-border,#d9e2ec)] text-xs"
                                />
                              </div>
                              <div>
                                <Label htmlFor={`feedback-column-type-${column.columnId}`} className="text-[11px] text-[var(--pfm-text-muted,#5d6b7c)]">형식</Label>
                                <select
                                  id={`feedback-column-type-${column.columnId}`}
                                  disabled={!!pendingAction}
                                  value={draft.dataType}
                                  onChange={(event) => setColumnDrafts(prev => ({
                                    ...prev,
                                    [column.columnId]: { ...prev[column.columnId], dataType: event.target.value as FeedbackColumnDataType },
                                  }))}
                                  className="mt-1 h-9 w-full rounded-[var(--pfm-radius-control,8px)] border border-[var(--pfm-border,#d9e2ec)] bg-white px-2 text-xs"
                                >
                                  {FEEDBACK_COLUMN_DATA_TYPES.map(dataType => (
                                    <option key={dataType} value={dataType}>{dataType}</option>
                                  ))}
                                </select>
                              </div>
                              <label className="flex min-h-11 items-center gap-1.5 text-xs text-[var(--pfm-text,#132238)]">
                                <input
                                  type="checkbox"
                                  disabled={!!pendingAction}
                                  checked={draft.isRequired}
                                  onChange={(event) => setColumnDrafts(prev => ({
                                    ...prev,
                                    [column.columnId]: { ...prev[column.columnId], isRequired: event.target.checked },
                                  }))}
                                  className="h-4 w-4"
                                />
                                필수
                              </label>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-9 rounded-[var(--pfm-radius-control,8px)] text-xs [@media(pointer:coarse)]:h-11"
                                disabled={!!pendingAction}
                                onClick={() => void saveColumn(column)}
                              >
                                {isSavingColumn ? <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" /> : <Save className="h-3.5 w-3.5" />}
                                저장
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-9 w-9 rounded-[var(--pfm-radius-control,8px)] text-destructive [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
                                disabled={!!pendingAction}
                                title={`"${column.name}" 질문 삭제`}
                                onClick={() => requestGuardedAction(`"${column.name}" 질문 삭제`, () => removeColumn(column))}
                              >
                                {isDeletingColumn ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /> : <Trash2 className="h-4 w-4" />}
                              </Button>
                            </div>
                          );
                        })}

                        <div className="grid gap-2 rounded-[var(--pfm-radius-control,8px)] border border-dashed border-[var(--pfm-border,#d9e2ec)] p-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto_auto] sm:items-end">
                          <div>
                            <Label htmlFor="feedback-new-column-name" className="text-[11px] text-[var(--pfm-text-muted,#5d6b7c)]">새 질문</Label>
                            <Input
                              id="feedback-new-column-name"
                              disabled={!!pendingAction}
                              value={newColumnDraft.name}
                              placeholder="예: 관찰된 미세조직"
                              onChange={(event) => setNewColumnDraft(prev => ({ ...prev, name: event.target.value }))}
                              className="mt-1 h-9 rounded-[var(--pfm-radius-control,8px)] border-[var(--pfm-border,#d9e2ec)] text-xs"
                            />
                          </div>
                          <div>
                            <Label htmlFor="feedback-new-column-type" className="text-[11px] text-[var(--pfm-text-muted,#5d6b7c)]">형식</Label>
                            <select
                              id="feedback-new-column-type"
                              disabled={!!pendingAction}
                              value={newColumnDraft.dataType}
                              onChange={(event) => setNewColumnDraft(prev => ({ ...prev, dataType: event.target.value as FeedbackColumnDataType }))}
                              className="mt-1 h-9 w-full rounded-[var(--pfm-radius-control,8px)] border border-[var(--pfm-border,#d9e2ec)] bg-white px-2 text-xs"
                            >
                              {FEEDBACK_COLUMN_DATA_TYPES.map(dataType => (
                                <option key={dataType} value={dataType}>{dataType}</option>
                              ))}
                            </select>
                          </div>
                          <label className="flex min-h-11 items-center gap-1.5 text-xs text-[var(--pfm-text,#132238)]">
                            <input
                              type="checkbox"
                              disabled={!!pendingAction}
                              checked={newColumnDraft.isRequired}
                              onChange={(event) => setNewColumnDraft(prev => ({ ...prev, isRequired: event.target.checked }))}
                              className="h-4 w-4"
                            />
                            필수
                          </label>
                          <Button
                            type="button"
                            size="sm"
                            className="h-9 rounded-[var(--pfm-radius-control,8px)] bg-[var(--pfm-primary,#07539a)] text-xs font-semibold text-white hover:brightness-95 [@media(pointer:coarse)]:h-11"
                            disabled={!!pendingAction || !newColumnDraft.name.trim()}
                            onClick={() => void addColumn()}
                          >
                            {pendingAction === 'add-column' ? <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" /> : <Plus className="h-3.5 w-3.5" />}
                            추가
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </section>

            {loadingSheet ? (
              <div className="flex min-h-72 items-center justify-center rounded-[var(--pfm-radius-panel,12px)] border border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)]">
                <Loader2 className="h-5 w-5 animate-spin text-[var(--pfm-text-muted,#5d6b7c)] motion-reduce:animate-none" />
              </div>
            ) : selectedForm ? (
              <>
                <section className="space-y-4" aria-label="Feedback response form">
                  <div className="overflow-hidden rounded-[var(--pfm-radius-panel,12px)] border border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] shadow-sm">
                    <div className="h-2 bg-[linear-gradient(90deg,var(--pfm-primary,#07539a),#0f766e)]" />
                    <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <div className="flex items-center gap-2">
                          <Send className="h-4 w-4 text-[var(--pfm-primary,#07539a)]" aria-hidden="true" />
                          <h3 className="text-base font-semibold text-[var(--pfm-text,#132238)]">새 응답 작성</h3>
                        </div>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        className="h-9 rounded-[var(--pfm-radius-control,8px)] bg-[var(--pfm-primary,#07539a)] text-xs font-semibold text-white hover:brightness-95 [@media(pointer:coarse)]:h-11"
                        disabled={!!pendingAction || !activeJobId || orderedColumns.length === 0}
                        onClick={() => void saveNewRow()}
                      >
                        {pendingAction === 'save-row' ? <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" /> : <Check className="h-3.5 w-3.5" />}
                        추가
                      </Button>
                    </div>
                  </div>

                  {orderedColumns.map((column, columnIndex) => {
                    const cellLabel = `${getSpreadsheetColumnLabel(columnIndex)}${rows.length + 2}`;
                    const cellValue = newRowDraft[column.columnId] ?? '';
                    const fieldId = `feedback-new-row-${column.columnId}`;

                    return (
                      <div
                        key={column.columnId}
                        className="rounded-[var(--pfm-radius-panel,12px)] border border-[var(--pfm-border,#d9e2ec)] border-l-4 border-l-[var(--pfm-primary,#07539a)] bg-[var(--pfm-surface,#fff)] px-5 py-4 shadow-sm transition focus-within:border-[var(--pfm-primary,#07539a)] focus-within:shadow-md"
                      >
                        <div className="min-w-0">
                          <span className="mb-3 inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-[var(--pfm-primary-soft,#e7f1fb)] px-2 font-mono text-xs font-semibold text-[var(--pfm-primary,#07539a)]">
                            {columnIndex + 1}
                          </span>
                          <Label htmlFor={fieldId} className="block text-sm font-semibold text-[var(--pfm-text,#132238)]">
                            {column.name}
                            {column.isRequired && <span className="ml-1 text-destructive">*</span>}
                          </Label>
                          {column.description && (
                            <p className="mt-1 text-xs leading-5 text-slate-600">{column.description}</p>
                          )}
                        </div>
                        <div className="mt-4">
                          {renderFeedbackInput({
                            cellLabel,
                            cellValue,
                            column,
                            id: fieldId,
                            name: fieldId,
                            onChange: (value) => updateNewRowDraftValue(column.columnId, value),
                            suffix: '새 응답',
                          })}
                        </div>
                      </div>
                    );
                  })}
                </section>

                <section className="overflow-hidden rounded-[var(--pfm-radius-panel,12px)] border border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] shadow-sm">
                  <div className="flex flex-col gap-2 border-b border-[var(--pfm-border,#d9e2ec)] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-2">
                      <ListChecks className="h-4 w-4 text-[var(--pfm-primary,#07539a)]" aria-hidden="true" />
                      <h3 className="text-base font-semibold text-[var(--pfm-text,#132238)]">응답</h3>
                    </div>
                  </div>

                  {rows.length === 0 ? (
                    <p className="px-5 py-8 text-sm text-[var(--pfm-text-muted,#5d6b7c)]">저장된 응답이 없습니다.</p>
                  ) : (
                    <div className="space-y-3 bg-[var(--pfm-surface-subtle,#f7f9fc)] p-3 sm:p-4">
                      {rows.map((row, rowIndex) => {
                        const canEditRow = canEditFeedbackRow(row, user);
                        const draft = rowValueDrafts[row.rowId] ?? createRowDraft(orderedColumns, row);
                        const rowIsDirty = dirtyRowIds.has(row.rowId);
                        const rowSaveError = rowSaveErrors[row.rowId];
                        const rowSaveErrorId = `feedback-row-${row.rowId}-save-error`;

                        return (
                          <article
                            key={row.rowId}
                            data-feedback-response={row.rowId}
                            className="overflow-hidden rounded-[var(--pfm-radius-panel,12px)] border border-[var(--pfm-border,#d9e2ec)] bg-white shadow-sm"
                          >
                            <div className="flex flex-col gap-3 border-b border-[var(--pfm-border,#d9e2ec)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <h4 className="text-sm font-semibold text-[var(--pfm-text,#132238)]">응답 {rowIndex + 1}</h4>
                                  {rowIsDirty && <Badge className="bg-amber-100 text-amber-900 hover:bg-amber-100">unsaved</Badge>}
                                </div>
                              </div>
                              {canEditRow && (
                                <div className="flex shrink-0 items-center gap-1">
                                  <Button
                                    type="button"
                                    variant={rowIsDirty ? 'default' : 'outline'}
                                    size="sm"
                                    className={cn(
                                      'h-8 rounded-[var(--pfm-radius-control,8px)] px-3 text-xs [@media(pointer:coarse)]:h-11',
                                      rowIsDirty && 'bg-[var(--pfm-primary,#07539a)] text-white hover:brightness-95',
                                    )}
                                    disabled={!rowIsDirty || !!pendingAction}
                                    onClick={() => void saveExistingRow(row)}
                                  >
                                    {pendingAction === `save-row:${row.rowId}` ? <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" /> : <Save className="h-3.5 w-3.5" />}
                                    저장
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 rounded-[var(--pfm-radius-control,8px)] text-destructive [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
                                    aria-label={`응답 ${rowIndex + 1} 삭제`}
                                    title="응답 삭제"
                                    disabled={!!pendingAction}
                                    onClick={() => void removeRow(row)}
                                  >
                                    {pendingAction === `delete-row:${row.rowId}` ? <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" /> : <Trash2 className="h-3.5 w-3.5" />}
                                  </Button>
                                </div>
                              )}
                            </div>
                            {rowSaveError && (
                              <p id={rowSaveErrorId} className="border-b border-red-100 bg-red-50 px-4 py-2 text-[11px] text-destructive" role="alert">
                                {rowSaveError}
                              </p>
                            )}
                            <div className="grid gap-4 px-4 py-4 md:grid-cols-2">
                              {orderedColumns.map((column, columnIndex) => {
                                const cellLabel = `${getSpreadsheetColumnLabel(columnIndex)}${rowIndex + 2}`;
                                const cellValue = draft[column.columnId] ?? '';
                                const fieldId = `feedback-row-${row.rowId}-${column.columnId}`;

                                return (
                                  <div key={column.columnId} className="min-w-0">
                                    <div className="flex items-start justify-between gap-2">
                                      <Label htmlFor={fieldId} className="text-xs font-semibold text-[var(--pfm-text,#132238)]">
                                        {column.name}
                                        {column.isRequired && <span className="ml-1 text-destructive">*</span>}
                                      </Label>
                                    </div>
                                    <div className="mt-2">
                                      {canEditRow ? (
                                        renderFeedbackInput({
                                          cellLabel,
                                          cellValue,
                                          column,
                                          describedBy: rowSaveError ? rowSaveErrorId : undefined,
                                          id: fieldId,
                                          invalid: !!rowSaveError,
                                          name: fieldId,
                                          onChange: (value) => updateExistingRowDraftValue(row, column, value),
                                        })
                                      ) : (
                                        <div
                                          className="min-h-11 w-full truncate border-b border-[var(--pfm-border,#d9e2ec)] px-0 text-left text-sm text-[var(--pfm-text,#132238)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pfm-primary,#07539a)]"
                                          title={cellValue}
                                        >
                                          {cellValue || '-'}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </section>
              </>
            ) : (
              <section className="flex min-h-72 items-center justify-center rounded-[var(--pfm-radius-panel,12px)] border border-dashed border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] px-5 py-10 text-center">
                <p className="max-w-sm text-sm leading-6 text-[var(--pfm-text-muted,#5d6b7c)]">
                  {isExperimenterMode
                    ? '왼쪽 목록에서 이번 실험에 맞는 피드백 시트를 선택하세요.'
                    : 'Sheet를 선택하세요.'}
                </p>
              </section>
            )}
          </div>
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
            <AlertDialogTitle>저장하지 않은 응답 편집이 있습니다</AlertDialogTitle>
            <AlertDialogDescription>
              {guardedActionLabel} 전에 변경 내용을 저장하거나 버릴지 선택하세요. 취소하면 현재 셀과 입력값을 그대로 유지합니다.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950" role="status">
            기존 응답 {dirtyRowIds.size}개{hasNewRowDraft ? ', 새 응답 1개' : ''}가 저장되지 않았습니다.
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
