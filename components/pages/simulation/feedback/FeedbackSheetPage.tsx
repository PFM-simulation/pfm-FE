'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  ClipboardList,
  Eye,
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
import { MobileExpandableListItem } from '@/components/common/MobileExpandableListItem';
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
  buildFeedbackFormQueryKeys,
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
import { getCompleteCollectionQueryOptions } from '@/lib/queryPolicies';
import { cn } from '@/lib/utils';
import { useServerDraftReconciliation } from '@/hooks/useServerDraftReconciliation';

interface FeedbackSheetUser {
  userId: string;
  role: string;
}

const FEEDBACK_MUTABLE_QUERY_OPTIONS = {
  staleTime: 0,
  refetchOnWindowFocus: true,
} as const;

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
 * 명시적으로 새 시트를 만든 직후 누락된 기본 질문을 만들어준다.
 *
 * 조회/refetch에서는 호출하지 않는다. 이름 기준으로 이미 생성된 질문을 건너뛰고,
 * 각 성공 응답을 즉시 게시해 순차 POST 일부 실패도 빈 시트로 숨기지 않는다.
 */
async function seedDefaultFeedbackColumns(
  form: FeedbackForm,
  onProgress?: (form: FeedbackForm) => void,
): Promise<FeedbackForm> {
  let currentForm = form;
  const existingNames = new Set(form.columns.map(column => getColumnNameKey(column.name)));
  for (const spec of DEFAULT_FEEDBACK_COLUMNS) {
    const nameKey = getColumnNameKey(spec.name);
    if (existingNames.has(nameKey)) continue;
    currentForm = await createFeedbackFormColumn(currentForm.formId, {
      name: spec.name,
      dataType: spec.dataType,
      description: spec.description,
      isRequired: spec.isRequired,
      displayOrder: spec.displayOrder,
    });
    existingNames.add(nameKey);
    onProgress?.(currentForm);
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

function isFeedbackColumnDraftEqual(
  draft: FeedbackColumnDraft | undefined,
  column: FeedbackFormColumn,
): boolean {
  return !!draft
    && draft.name === column.name
    && draft.dataType === column.dataType
    && draft.isRequired === column.isRequired
    && draft.displayOrder === column.displayOrder;
}

function isNewFeedbackColumnDraftEmpty(draft: FeedbackColumnDraft): boolean {
  const emptyDraft = createNewColumnDraft();
  return draft.name === emptyDraft.name
    && draft.dataType === emptyDraft.dataType
    && draft.isRequired === emptyDraft.isRequired
    && draft.displayOrder === emptyDraft.displayOrder;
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

function getFeedbackRowServerSignature(row: FeedbackFormRow): string {
  return JSON.stringify({
    updatedAt: row.updatedAt,
    values: Object.entries(row.values).sort(([left], [right]) => left.localeCompare(right)),
  });
}

function getFeedbackColumnSchemaSignature(columns: FeedbackFormColumn[]): string {
  return JSON.stringify(columns.map(column => ({
    columnId: column.columnId,
    dataType: column.dataType,
    displayOrder: column.displayOrder,
    isRequired: column.isRequired,
    name: column.name,
    updatedAt: column.updatedAt,
  })));
}

type FeedbackRowConflict =
  | { kind: 'updated'; serverRow: FeedbackFormRow }
  | { kind: 'deleted'; previousRow: FeedbackFormRow };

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
  const queryClient = useQueryClient();
  const canUseFeedback = canUseFeedbackFeature(user.role);
  const isExperimenterMode = mode === 'experimenter';

  const [selectedFormId, setSelectedFormId] = useState<string | null>(null);
  const [activeJobId, setActiveJobId] = useState(initialJobId?.trim() ?? '');
  const [formDraft, setFormDraft] = useState<FeedbackFormDraft>(() => createFormDraft(null));
  const [columnDrafts, setColumnDrafts] = useState<Record<string, FeedbackColumnDraft>>({});
  const [newColumnDraft, setNewColumnDraft] = useState<FeedbackColumnDraft>(() => createNewColumnDraft());
  const [isColumnEditorOpen, setIsColumnEditorOpen] = useState(false);
  const [newRowDraft, setNewRowDraft] = useState<Record<string, string>>({});
  const [rowValueDrafts, setRowValueDrafts] = useState<Record<string, Record<string, string>>>({});
  const [dirtyRowIds, setDirtyRowIds] = useState<Set<string>>(() => new Set());
  const [rowSaveErrors, setRowSaveErrors] = useState<Record<string, string>>({});
  const [rowDraftSourceRows, setRowDraftSourceRows] = useState<Record<string, FeedbackFormRow>>({});
  const [rowConflicts, setRowConflicts] = useState<Record<string, FeedbackRowConflict>>({});
  const [hasRowSchemaConflict, setHasRowSchemaConflict] = useState(false);
  const dirtyRowIdsRef = useRef(dirtyRowIds);
  dirtyRowIdsRef.current = dirtyRowIds;
  const rowValueDraftsRef = useRef(rowValueDrafts);
  rowValueDraftsRef.current = rowValueDrafts;
  const rowDraftSourceRowsRef = useRef(rowDraftSourceRows);
  rowDraftSourceRowsRef.current = rowDraftSourceRows;
  const rowConflictsRef = useRef(rowConflicts);
  rowConflictsRef.current = rowConflicts;
  const rowDraftContextRef = useRef('');
  const rowSchemaSignatureRef = useRef('');
  const rowServerBaselineSignaturesRef = useRef<Map<string, string>>(new Map());
  const activeJobIdRef = useRef(activeJobId);
  activeJobIdRef.current = activeJobId;
  const activeJobContextGenerationRef = useRef(0);
  const requestedJobId = initialJobId?.trim() ?? '';
  const requestedJobIdRef = useRef(requestedJobId);
  requestedJobIdRef.current = requestedJobId;
  const isExperimenterModeRef = useRef(isExperimenterMode);
  isExperimenterModeRef.current = isExperimenterMode;
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const pendingActionRef = useRef<string | null>(null);
  const [error, setError] = useState<unknown | null>(null);
  const [guardedActionLabel, setGuardedActionLabel] = useState<string | null>(null);
  const guardedActionRef = useRef<(() => void | Promise<void>) | null>(null);
  const guardedActionOpenerRef = useRef<HTMLElement | null>(null);
  const [deferredJobTransitionTarget, setDeferredJobTransitionTarget] = useState<string | null>(null);
  const [jobTransitionRetryKey, setJobTransitionRetryKey] = useState(0);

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

  const formsQueryKey = buildFeedbackFormQueryKeys.allForms();
  const formsQuery = useQuery({
    queryKey: formsQueryKey,
    queryFn: listAllFeedbackForms,
    ...getCompleteCollectionQueryOptions(queryClient.getQueryState(formsQueryKey)?.error),
    enabled: canUseFeedback,
  });
  const forms = useMemo(() => formsQuery.data ?? [], [formsQuery.data]);
  const selectedFormQuery = useQuery({
    queryKey: buildFeedbackFormQueryKeys.form(selectedFormId ?? ''),
    // Query functions are read-only: focus/refetch/retry must never create schema.
    queryFn: () => getFeedbackForm(selectedFormId ?? ''),
    ...FEEDBACK_MUTABLE_QUERY_OPTIONS,
    enabled: canUseFeedback && !!selectedFormId,
  });
  const selectedForm = selectedFormQuery.data ?? null;
  const rowQueryParams = useMemo(
    () => ({ jobId: activeJobId || undefined }),
    [activeJobId],
  );
  const rowsQueryKey = buildFeedbackFormQueryKeys.allRows(
    selectedFormId ?? '',
    rowQueryParams,
  );
  const rowsQuery = useQuery({
    queryKey: rowsQueryKey,
    queryFn: () => listAllFeedbackFormRows(selectedFormId ?? '', rowQueryParams),
    ...getCompleteCollectionQueryOptions(queryClient.getQueryState(rowsQueryKey)?.error),
    enabled: canUseFeedback && !!selectedFormId,
  });
  const rows = useMemo(() => rowsQuery.data ?? [], [rowsQuery.data]);
  const loadingForms = formsQuery.isLoading;
  const loadingSheet = selectedFormQuery.isLoading || rowsQuery.isLoading;
  const displayedError = error ?? formsQuery.error ?? selectedFormQuery.error ?? rowsQuery.error;
  const isSelectedFormMissing = formsQuery.isSuccess
    && selectedFormId !== null
    && !forms.some(form => form.formId === selectedFormId);
  const requireAvailableSelectedForm = useCallback((): boolean => {
    if (!isSelectedFormMissing) return true;
    setError(new Error('원본 시트가 서버에서 삭제되어 더 이상 저장하거나 변경할 수 없습니다. 초안을 버린 뒤 이동하세요.'));
    return false;
  }, [isSelectedFormMissing]);
  const orderedColumns = useMemo(() => getOrderedFeedbackColumns(selectedForm), [selectedForm]);
  const rowSchemaSignature = useMemo(
    () => getFeedbackColumnSchemaSignature(orderedColumns),
    [orderedColumns],
  );

  const {
    commitServerSnapshot: commitFormServerSnapshot,
    hasConflict: hasFormDraftConflict,
    hasLocalChanges: hasLocalFormChanges,
    isSnapshotAtBaseline: isFormSnapshotAtBaseline,
    keepLocalDraft: keepLocalFormDraft,
    reloadServerDraft: reloadServerFormDraft,
  } = useServerDraftReconciliation({
    scopeKey: `feedback-form:${selectedFormId ?? 'none'}`,
    snapshot: selectedFormQuery.data,
    draft: formDraft,
    toDraft: createFormDraft,
    applyDraft: setFormDraft,
  });

  const {
    commitServerSnapshot: commitColumnServerSnapshot,
    hasConflict: hasColumnDraftConflict,
    hasLocalChanges: hasLocalColumnChanges,
    isSnapshotAtBaseline: isColumnSnapshotAtBaseline,
    keepLocalDraft: keepLocalColumnDrafts,
    reloadServerDraft: reloadServerColumnDrafts,
  } = useServerDraftReconciliation({
    scopeKey: `feedback-columns:${selectedFormId ?? 'none'}`,
    snapshot: selectedFormQuery.data?.columns,
    draft: columnDrafts,
    toDraft: createColumnDrafts,
    applyDraft: setColumnDrafts,
  });
  const assertFreshFeedbackFormBaseline = useCallback(async (
    formId: string,
    checks: { form?: boolean; columns?: boolean },
  ): Promise<FeedbackForm> => {
    const freshForm = await getFeedbackForm(formId);
    queryClient.setQueryData(buildFeedbackFormQueryKeys.form(formId), freshForm);

    const formChanged = checks.form === true && !isFormSnapshotAtBaseline(freshForm);
    const columnsChanged = checks.columns === true
      && !isColumnSnapshotAtBaseline(freshForm.columns);
    if (formChanged || columnsChanged) {
      throw new Error(
        formChanged && columnsChanged
          ? '저장 직전 서버에서 시트 정보와 질문 구성이 변경되었습니다. 충돌을 먼저 확인하세요.'
          : formChanged
            ? '저장 직전 서버에서 시트 정보가 변경되었습니다. 충돌을 먼저 확인하세요.'
            : '저장 직전 서버에서 질문 구성이 변경되었습니다. 충돌을 먼저 확인하세요.',
      );
    }

    return freshForm;
  }, [isColumnSnapshotAtBaseline, isFormSnapshotAtBaseline, queryClient]);
  const hasNewRowDraft = useMemo(
    () => Object.values(newRowDraft).some(value => value.trim().length > 0),
    [newRowDraft],
  );
  const hasUnsavedFormChanges = !isExperimenterMode && hasLocalFormChanges;
  const dirtyColumnIds = useMemo(() => (
    isExperimenterMode
      ? []
      : orderedColumns
        .filter(column => (
          columnDrafts[column.columnId] !== undefined
          && !isFeedbackColumnDraftEqual(columnDrafts[column.columnId], column)
        ))
        .map(column => column.columnId)
  ), [columnDrafts, isExperimenterMode, orderedColumns]);
  const orphanedColumnDraftIds = useMemo(() => {
    const serverColumnIds = new Set(orderedColumns.map(column => column.columnId));
    return Object.keys(columnDrafts).filter(columnId => !serverColumnIds.has(columnId));
  }, [columnDrafts, orderedColumns]);
  const hasUnsavedColumnChanges = !isExperimenterMode && hasLocalColumnChanges;
  const hasUnsavedNewColumnChanges = !isExperimenterMode
    && !isNewFeedbackColumnDraftEmpty(newColumnDraft);
  const hasUnsavedManagerChanges = hasUnsavedFormChanges
    || hasUnsavedColumnChanges
    || hasUnsavedNewColumnChanges
    || hasFormDraftConflict
    || hasColumnDraftConflict;
  const hasUnsavedRowChanges = dirtyRowIds.size > 0 || hasNewRowDraft;
  const hasUnsavedChanges = hasUnsavedManagerChanges || hasUnsavedRowChanges;

  useEffect(() => {
    if (!hasUnsavedChanges) return;

    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warnBeforeUnload);
    return () => window.removeEventListener('beforeunload', warnBeforeUnload);
  }, [hasUnsavedChanges]);

  useEffect(() => {
    const nextContext = `${selectedFormId ?? 'none'}:${activeJobId || 'none'}`;
    const contextChanged = rowDraftContextRef.current !== nextContext;
    const nextRowsById = new Map(rows.map(row => [row.rowId, row]));

    if (contextChanged) {
      const nextDrafts = Object.fromEntries(
        rows.map(row => [row.rowId, createRowDraft(orderedColumns, row)]),
      );
      const nextSources = Object.fromEntries(rows.map(row => [row.rowId, row]));
      const nextBaselines = new Map(
        rows.map(row => [row.rowId, getFeedbackRowServerSignature(row)]),
      );

      rowDraftContextRef.current = nextContext;
      rowSchemaSignatureRef.current = rowSchemaSignature;
      rowServerBaselineSignaturesRef.current = nextBaselines;
      rowValueDraftsRef.current = nextDrafts;
      rowDraftSourceRowsRef.current = nextSources;
      dirtyRowIdsRef.current = new Set();
      rowConflictsRef.current = {};
      setRowValueDrafts(nextDrafts);
      setRowDraftSourceRows(nextSources);
      setDirtyRowIds(new Set());
      setRowConflicts({});
      setRowSaveErrors({});
      setHasRowSchemaConflict(false);
      setNewRowDraft(createRowDraft(orderedColumns, null));
      return;
    }

    const dirtyIds = dirtyRowIdsRef.current;
    const previousDrafts = rowValueDraftsRef.current;
    const previousSources = rowDraftSourceRowsRef.current;
    const previousConflicts = rowConflictsRef.current;
    const nextDrafts: Record<string, Record<string, string>> = {};
    const nextSources: Record<string, FeedbackFormRow> = {};
    const nextConflicts: Record<string, FeedbackRowConflict> = {};
    const nextBaselines = new Map(rowServerBaselineSignaturesRef.current);

    for (const row of rows) {
      const rowId = row.rowId;
      const serverSignature = getFeedbackRowServerSignature(row);
      if (dirtyIds.has(rowId)) {
        nextDrafts[rowId] = previousDrafts[rowId] ?? createRowDraft(orderedColumns, row);
        nextSources[rowId] = previousSources[rowId] ?? row;
        const baselineSignature = nextBaselines.get(rowId);
        if (baselineSignature !== undefined && baselineSignature !== serverSignature) {
          nextConflicts[rowId] = { kind: 'updated', serverRow: row };
        } else {
          nextBaselines.set(rowId, serverSignature);
        }
        continue;
      }

      nextDrafts[rowId] = createRowDraft(orderedColumns, row);
      nextSources[rowId] = row;
      nextBaselines.set(rowId, serverSignature);
    }

    for (const rowId of dirtyIds) {
      if (nextRowsById.has(rowId)) continue;
      const previousSource = previousSources[rowId]
        ?? (previousConflicts[rowId]?.kind === 'deleted'
          ? previousConflicts[rowId].previousRow
          : undefined);
      if (!previousSource || !previousDrafts[rowId]) continue;

      nextDrafts[rowId] = previousDrafts[rowId];
      nextSources[rowId] = previousSource;
      nextConflicts[rowId] = { kind: 'deleted', previousRow: previousSource };
    }
    for (const rowId of nextBaselines.keys()) {
      if (!nextRowsById.has(rowId) && !dirtyIds.has(rowId)) nextBaselines.delete(rowId);
    }

    const schemaChanged = rowSchemaSignatureRef.current !== rowSchemaSignature;
    if (schemaChanged && (dirtyIds.size > 0 || hasNewRowDraft)) {
      setHasRowSchemaConflict(true);
    }
    rowSchemaSignatureRef.current = rowSchemaSignature;
    rowServerBaselineSignaturesRef.current = nextBaselines;
    rowValueDraftsRef.current = nextDrafts;
    rowDraftSourceRowsRef.current = nextSources;
    rowConflictsRef.current = nextConflicts;
    setRowValueDrafts(nextDrafts);
    setRowDraftSourceRows(nextSources);
    setRowConflicts(nextConflicts);
  }, [activeJobId, hasNewRowDraft, orderedColumns, rowSchemaSignature, rows, selectedFormId]);

  const displayedRows = useMemo(() => {
    const serverRowIds = new Set(rows.map(row => row.rowId));
    const deletedDraftRows = [...dirtyRowIds]
      .filter(rowId => !serverRowIds.has(rowId) && rowDraftSourceRows[rowId])
      .map(rowId => rowDraftSourceRows[rowId]);
    return [...rows, ...deletedDraftRows];
  }, [dirtyRowIds, rowDraftSourceRows, rows]);
  const rowConflictCount = Object.keys(rowConflicts).length;

  const refreshAll = useCallback(async () => {
    setError(null);
    await queryClient.invalidateQueries({ queryKey: buildFeedbackFormQueryKeys.root });
  }, [queryClient]);

  const publishFormSnapshot = useCallback(async (form: FeedbackForm) => {
    const upsertFormListSnapshot = () => {
      queryClient.setQueryData<FeedbackForm[]>(
        buildFeedbackFormQueryKeys.allForms(),
        (current) => {
          const formsSnapshot = current ?? [];
          return formsSnapshot.some(item => item.formId === form.formId)
            ? formsSnapshot.map(item => item.formId === form.formId ? form : item)
            : [...formsSnapshot, form];
        },
      );
    };

    queryClient.setQueryData(buildFeedbackFormQueryKeys.form(form.formId), form);
    upsertFormListSnapshot();
    await queryClient.invalidateQueries({ queryKey: buildFeedbackFormQueryKeys.formsRoot() });
    // Some deployments expose the newly committed detail before it appears in
    // the paginated list. Keep the mutation response visible until a later
    // focus/manual refetch confirms the list again.
    upsertFormListSnapshot();
  }, [queryClient]);

  const updateCurrentRowsSnapshot = useCallback((
    updater: (current: FeedbackFormRow[]) => FeedbackFormRow[],
  ) => {
    if (!selectedFormId) return;
    queryClient.setQueryData<FeedbackFormRow[]>(
      buildFeedbackFormQueryKeys.allRows(selectedFormId, rowQueryParams),
      (current) => updater(current ?? []),
    );
  }, [queryClient, rowQueryParams, selectedFormId]);

  const assertFreshFeedbackRowBaseline = useCallback(async (
    formId: string,
    row: FeedbackFormRow,
  ): Promise<FeedbackFormRow> => {
    const freshRows = await listAllFeedbackFormRows(formId, { jobId: row.jobId });
    const freshRow = freshRows.find(item => item.rowId === row.rowId) ?? null;
    if (freshRow) {
      queryClient.setQueryData(
        buildFeedbackFormQueryKeys.row(formId, freshRow.rowId),
        freshRow,
      );
      updateCurrentRowsSnapshot(previous => (
        previous.map(item => item.rowId === freshRow.rowId ? freshRow : item)
      ));
    } else {
      queryClient.removeQueries({
        queryKey: buildFeedbackFormQueryKeys.row(formId, row.rowId),
        exact: true,
      });
      updateCurrentRowsSnapshot(previous => previous.filter(item => item.rowId !== row.rowId));
    }

    const baselineSignature = rowServerBaselineSignaturesRef.current.get(row.rowId);
    if (!freshRow || baselineSignature !== getFeedbackRowServerSignature(freshRow)) {
      throw new Error(
        freshRow
          ? '저장 직전 서버에서 이 응답이 변경되었습니다. 충돌을 먼저 확인하세요.'
          : '저장 직전 서버에서 이 응답이 삭제되었습니다. 충돌을 먼저 확인하세요.',
      );
    }

    return freshRow;
  }, [queryClient, updateCurrentRowsSnapshot]);

  const invalidateFormRows = useCallback(async (formId: string) => {
    await queryClient.invalidateQueries({ queryKey: buildFeedbackFormQueryKeys.rowsRoot(formId) });
  }, [queryClient]);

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
    if (!rowServerBaselineSignaturesRef.current.has(row.rowId)) {
      rowServerBaselineSignaturesRef.current.set(row.rowId, getFeedbackRowServerSignature(row));
    }
    if (!rowDraftSourceRowsRef.current[row.rowId]) {
      rowDraftSourceRowsRef.current = {
        ...rowDraftSourceRowsRef.current,
        [row.rowId]: row,
      };
      setRowDraftSourceRows(rowDraftSourceRowsRef.current);
    }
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

  const applySavedRowSnapshot = useCallback((savedRow: FeedbackFormRow) => {
    const savedDraft = createRowDraft(orderedColumns, savedRow);
    rowServerBaselineSignaturesRef.current.set(
      savedRow.rowId,
      getFeedbackRowServerSignature(savedRow),
    );
    rowValueDraftsRef.current = {
      ...rowValueDraftsRef.current,
      [savedRow.rowId]: savedDraft,
    };
    rowDraftSourceRowsRef.current = {
      ...rowDraftSourceRowsRef.current,
      [savedRow.rowId]: savedRow,
    };
    const nextDirtyIds = new Set(dirtyRowIdsRef.current);
    nextDirtyIds.delete(savedRow.rowId);
    dirtyRowIdsRef.current = nextDirtyIds;
    const nextConflicts = { ...rowConflictsRef.current };
    delete nextConflicts[savedRow.rowId];
    rowConflictsRef.current = nextConflicts;

    setRowValueDrafts(rowValueDraftsRef.current);
    setRowDraftSourceRows(rowDraftSourceRowsRef.current);
    setDirtyRowIds(nextDirtyIds);
    setRowConflicts(nextConflicts);
    setRowSaveErrors(previous => {
      if (!previous[savedRow.rowId]) return previous;
      const next = { ...previous };
      delete next[savedRow.rowId];
      return next;
    });
    queryClient.setQueryData(
      buildFeedbackFormQueryKeys.row(savedRow.formId, savedRow.rowId),
      savedRow,
    );
    updateCurrentRowsSnapshot(previous => (
      previous.some(row => row.rowId === savedRow.rowId)
        ? previous.map(row => row.rowId === savedRow.rowId ? savedRow : row)
        : [...previous, savedRow]
    ));
  }, [orderedColumns, queryClient, updateCurrentRowsSnapshot]);

  const keepLocalRowChanges = useCallback((rowId: string) => {
    const conflict = rowConflictsRef.current[rowId];
    if (!conflict || conflict.kind !== 'updated') return;

    rowServerBaselineSignaturesRef.current.set(
      rowId,
      getFeedbackRowServerSignature(conflict.serverRow),
    );
    rowDraftSourceRowsRef.current = {
      ...rowDraftSourceRowsRef.current,
      [rowId]: conflict.serverRow,
    };
    const nextConflicts = { ...rowConflictsRef.current };
    delete nextConflicts[rowId];
    rowConflictsRef.current = nextConflicts;
    setRowDraftSourceRows(rowDraftSourceRowsRef.current);
    setRowConflicts(nextConflicts);
    setRowSaveErrors(previous => {
      if (!previous[rowId]) return previous;
      const next = { ...previous };
      delete next[rowId];
      return next;
    });
  }, []);

  const reloadServerRowDraft = useCallback((rowId: string) => {
    const conflict = rowConflictsRef.current[rowId];
    if (!conflict) return;

    const nextDrafts = { ...rowValueDraftsRef.current };
    const nextSources = { ...rowDraftSourceRowsRef.current };
    const nextDirtyIds = new Set(dirtyRowIdsRef.current);
    const nextConflicts = { ...rowConflictsRef.current };

    if (conflict.kind === 'updated') {
      nextDrafts[rowId] = createRowDraft(orderedColumns, conflict.serverRow);
      nextSources[rowId] = conflict.serverRow;
      rowServerBaselineSignaturesRef.current.set(
        rowId,
        getFeedbackRowServerSignature(conflict.serverRow),
      );
    } else {
      delete nextDrafts[rowId];
      delete nextSources[rowId];
      rowServerBaselineSignaturesRef.current.delete(rowId);
    }
    nextDirtyIds.delete(rowId);
    delete nextConflicts[rowId];

    rowValueDraftsRef.current = nextDrafts;
    rowDraftSourceRowsRef.current = nextSources;
    dirtyRowIdsRef.current = nextDirtyIds;
    rowConflictsRef.current = nextConflicts;
    setRowValueDrafts(nextDrafts);
    setRowDraftSourceRows(nextSources);
    setDirtyRowIds(nextDirtyIds);
    setRowConflicts(nextConflicts);
    setRowSaveErrors(previous => {
      if (!previous[rowId]) return previous;
      const next = { ...previous };
      delete next[rowId];
      return next;
    });
  }, [orderedColumns]);

  const keepLocalDraftsForCurrentSchema = useCallback(() => {
    const serverRowsById = new Map(rows.map(row => [row.rowId, row]));
    const nextDrafts = Object.fromEntries(
      Object.entries(rowValueDraftsRef.current).map(([rowId, draft]) => {
        const serverRow = serverRowsById.get(rowId);
        const currentColumnValues = Object.fromEntries(orderedColumns.map(column => [
          column.columnId,
          draft[column.columnId] ?? serverRow?.values[column.columnId] ?? '',
        ]));
        return [rowId, { ...draft, ...currentColumnValues }];
      }),
    );
    const currentNewRowValues = Object.fromEntries(orderedColumns.map(column => [
      column.columnId,
      newRowDraft[column.columnId] ?? '',
    ]));

    rowValueDraftsRef.current = nextDrafts;
    setRowValueDrafts(nextDrafts);
    setNewRowDraft(previous => ({ ...previous, ...currentNewRowValues }));
    setHasRowSchemaConflict(false);
  }, [newRowDraft, orderedColumns, rows]);

  const reloadServerRowsForCurrentSchema = useCallback(() => {
    const nextDrafts = Object.fromEntries(
      rows.map(row => [row.rowId, createRowDraft(orderedColumns, row)]),
    );
    const nextSources = Object.fromEntries(rows.map(row => [row.rowId, row]));
    const nextBaselines = new Map(
      rows.map(row => [row.rowId, getFeedbackRowServerSignature(row)]),
    );

    rowValueDraftsRef.current = nextDrafts;
    rowDraftSourceRowsRef.current = nextSources;
    dirtyRowIdsRef.current = new Set();
    rowConflictsRef.current = {};
    rowServerBaselineSignaturesRef.current = nextBaselines;
    setRowValueDrafts(nextDrafts);
    setRowDraftSourceRows(nextSources);
    setDirtyRowIds(new Set());
    setRowConflicts({});
    setRowSaveErrors({});
    setNewRowDraft(createRowDraft(orderedColumns, null));
    setHasRowSchemaConflict(false);
  }, [orderedColumns, rows]);

  const createForm = async () => {
    const action = 'create-form';
    if (!beginPendingAction(action)) return;
    setError(null);
    try {
      const createdForm = await createFeedbackForm({
        name: createDefaultFeedbackFormName(forms),
        description: null,
      });
      setFormDraft(createFormDraft(createdForm));
      setNewColumnDraft(createNewColumnDraft());
      setSelectedFormId(createdForm.formId);
      // Publish the committed Form before the non-atomic compatibility seeding.
      // If a later column POST fails, the created/partial Form remains visible
      // and a retry can add only the still-missing default names.
      await publishFormSnapshot(createdForm);
      const form = await seedDefaultFeedbackColumns(createdForm, partialForm => {
        queryClient.setQueryData(
          buildFeedbackFormQueryKeys.form(partialForm.formId),
          partialForm,
        );
      });
      setFormDraft(createFormDraft(form));
      await publishFormSnapshot(form);
    } catch (actionError) {
      setError(actionError);
    } finally {
      finishPendingAction(action);
    }
  };

  const saveForm = async () => {
    if (!selectedForm) return;
    if (!requireAvailableSelectedForm()) return;
    if (hasFormDraftConflict) {
      setError(new Error('서버에서도 시트 정보가 변경되었습니다. 로컬 초안 또는 서버 값을 먼저 선택하세요.'));
      return;
    }
    const name = formDraft.name.trim();
    if (!name) {
      setError(new Error('Sheet 이름을 입력하세요.'));
      return;
    }

    const action = 'save-form';
    if (!beginPendingAction(action)) return;
    setError(null);
    try {
      await assertFreshFeedbackFormBaseline(selectedForm.formId, { form: true });
      const updatedForm = await updateFeedbackForm(selectedForm.formId, {
        name,
        description: formDraft.description.trim() || null,
      });
      commitFormServerSnapshot(updatedForm);
      await publishFormSnapshot(updatedForm);
    } catch (actionError) {
      setError(actionError);
    } finally {
      finishPendingAction(action);
    }
  };

  // ---------- Column management (manager mode) ----------
  const addColumn = async () => {
    if (!selectedForm) return;
    if (!requireAvailableSelectedForm()) return;
    if (hasColumnDraftConflict) {
      setError(new Error('서버에서도 질문 구성이 변경되었습니다. 로컬 초안 또는 서버 값을 먼저 선택하세요.'));
      return;
    }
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
      await assertFreshFeedbackFormBaseline(selectedForm.formId, { columns: true });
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
      const canonicalColumnDrafts = createColumnDrafts(form.columns);
      commitColumnServerSnapshot(form.columns, {
        ...canonicalColumnDrafts,
        ...columnDrafts,
      });
      await publishFormSnapshot(form);
      await invalidateFormRows(form.formId);
      setNewColumnDraft(createNewColumnDraft());
    } catch (actionError) {
      setError(actionError);
    } finally {
      finishPendingAction(action);
    }
  };

  const saveColumn = async (column: FeedbackFormColumn) => {
    if (!selectedForm) return;
    if (!requireAvailableSelectedForm()) return;
    if (hasColumnDraftConflict) {
      setError(new Error('서버에서도 질문 구성이 변경되었습니다. 로컬 초안 또는 서버 값을 먼저 선택하세요.'));
      return;
    }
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
      await assertFreshFeedbackFormBaseline(selectedForm.formId, { columns: true });
      const form = await updateFeedbackFormColumn(selectedForm.formId, column.columnId, {
        name,
        dataType: draft.dataType,
        isRequired: draft.isRequired,
        displayOrder: draft.displayOrder,
      });
      const canonicalColumnDrafts = createColumnDrafts(form.columns);
      commitColumnServerSnapshot(form.columns, {
        ...canonicalColumnDrafts,
        ...columnDrafts,
        [column.columnId]: canonicalColumnDrafts[column.columnId],
      });
      await publishFormSnapshot(form);
      await invalidateFormRows(form.formId);
    } catch (actionError) {
      setError(actionError);
    } finally {
      finishPendingAction(action);
    }
  };

  const removeColumn = async (column: FeedbackFormColumn) => {
    if (!selectedForm) return;
    if (!requireAvailableSelectedForm()) return;

    const action = `delete-column:${column.columnId}`;
    if (!beginPendingAction(action)) return;
    setError(null);
    try {
      await assertFreshFeedbackFormBaseline(selectedForm.formId, { columns: true });
      await deleteFeedbackFormColumn(selectedForm.formId, column.columnId);
      const tombstoneForm: FeedbackForm = {
        ...selectedForm,
        columns: selectedForm.columns.filter(item => item.columnId !== column.columnId),
      };
      // DELETE is already committed. Reflect its tombstone before the optional
      // canonical GET so a failed reconciliation cannot resurrect the column.
      commitColumnServerSnapshot(tombstoneForm.columns);
      await publishFormSnapshot(tombstoneForm);
      await invalidateFormRows(tombstoneForm.formId);
      // 삭제 응답은 form 전체가 아니라 {formId, columnId, deleted} 이므로 상세를 다시 읽는다.
      const form = await getFeedbackForm(selectedForm.formId);
      commitColumnServerSnapshot(form.columns);
      await publishFormSnapshot(form);
      await invalidateFormRows(form.formId);
    } catch (actionError) {
      setError(actionError);
    } finally {
      finishPendingAction(action);
    }
  };

  const removeForm = async () => {
    if (!selectedForm) return;
    if (!requireAvailableSelectedForm()) return;
    if (pendingActionRef.current !== null) return;
    if (!window.confirm(`Delete sheet "${selectedForm.name}"?`)) return;

    const action = 'delete-form';
    if (!beginPendingAction(action)) return;
    setError(null);
    try {
      const deletedFormId = selectedForm.formId;
      const removeDeletedFormListSnapshot = () => {
        queryClient.setQueryData<FeedbackForm[]>(
          buildFeedbackFormQueryKeys.allForms(),
          (current) => (current ?? []).filter(form => form.formId !== deletedFormId),
        );
      };
      await assertFreshFeedbackFormBaseline(deletedFormId, { form: true, columns: true });
      await deleteFeedbackForm(deletedFormId);
      queryClient.removeQueries({ queryKey: buildFeedbackFormQueryKeys.formRoot(deletedFormId) });
      removeDeletedFormListSnapshot();
      setNewColumnDraft(createNewColumnDraft());
      setSelectedFormId(null);
      await queryClient.invalidateQueries({ queryKey: buildFeedbackFormQueryKeys.formsRoot() });
      removeDeletedFormListSnapshot();
    } catch (actionError) {
      setError(actionError);
    } finally {
      finishPendingAction(action);
    }
  };

  const saveNewRow = async () => {
    if (!selectedForm) return;
    if (!requireAvailableSelectedForm()) return;
    if (hasRowSchemaConflict) {
      setError(new Error('서버에서 질문 구성이 변경되었습니다. 질문 구성 충돌을 먼저 확인하세요.'));
      return;
    }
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
      await assertFreshFeedbackFormBaseline(selectedForm.formId, { columns: true });
      const createdRow = await createFeedbackFormRow(selectedForm.formId, { jobId, values });
      updateCurrentRowsSnapshot((previous) => [...previous, createdRow]);
      setNewRowDraft(createRowDraft(orderedColumns, null));
      await invalidateFormRows(selectedForm.formId);
    } catch (actionError) {
      setError(actionError);
    } finally {
      finishPendingAction(action);
    }
  };

  const saveExistingRow = async (row: FeedbackFormRow) => {
    if (!selectedForm || !canEditFeedbackRow(row, user)) return;
    if (!requireAvailableSelectedForm()) return;
    if (hasRowSchemaConflict) {
      setError(new Error('서버에서 질문 구성이 변경되었습니다. 질문 구성 충돌을 먼저 확인하세요.'));
      return;
    }
    const rowConflict = rowConflictsRef.current[row.rowId];
    if (rowConflict) {
      const message = rowConflict.kind === 'deleted'
        ? '이 응답은 서버에서 삭제되었습니다. 새 응답으로 복구하거나 초안을 버리세요.'
        : '이 응답은 서버에서도 변경되었습니다. 로컬 또는 서버 값을 먼저 선택하세요.';
      setRowSaveErrors(previous => ({ ...previous, [row.rowId]: message }));
      setError(new Error(message));
      return;
    }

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
      await assertFreshFeedbackRowBaseline(selectedForm.formId, row);
      const savedRow = await updateFeedbackFormRow(selectedForm.formId, row.rowId, { values });
      applySavedRowSnapshot(savedRow);
      await invalidateFormRows(selectedForm.formId);
    } catch (actionError) {
      setRowSaveErrors(prev => ({
        ...prev,
        [row.rowId]: getErrorMessage(actionError, '이 응답을 저장하지 못했습니다.'),
      }));
      setError(actionError);
      await invalidateFormRows(selectedForm.formId);
    } finally {
      finishPendingAction(action);
    }
  };

  const restoreDeletedRow = async (rowId: string) => {
    if (!selectedForm || hasRowSchemaConflict) return;
    if (!requireAvailableSelectedForm()) return;
    const conflict = rowConflictsRef.current[rowId];
    const draft = rowValueDraftsRef.current[rowId];
    if (!conflict || conflict.kind !== 'deleted' || !draft) return;
    if (!hasRequiredRowValues(orderedColumns, draft)) {
      const message = '복구할 응답의 필수 값을 확인하세요.';
      setRowSaveErrors(previous => ({ ...previous, [rowId]: message }));
      setError(new Error(message));
      return;
    }

    const values = getAllRowValues(orderedColumns, draft);
    if (Object.keys(getNonEmptyRowValues(orderedColumns, values)).length === 0) {
      const message = '복구할 값을 하나 이상 입력하세요.';
      setRowSaveErrors(previous => ({ ...previous, [rowId]: message }));
      setError(new Error(message));
      return;
    }

    const action = `restore-row:${rowId}`;
    if (!beginPendingAction(action)) return;
    setError(null);
    try {
      const restoredRow = await createFeedbackFormRow(selectedForm.formId, {
        jobId: conflict.previousRow.jobId,
        values,
      });
      reloadServerRowDraft(rowId);
      applySavedRowSnapshot(restoredRow);
      await invalidateFormRows(selectedForm.formId);
    } catch (actionError) {
      setRowSaveErrors(previous => ({
        ...previous,
        [rowId]: getErrorMessage(actionError, '삭제된 응답을 새 응답으로 복구하지 못했습니다.'),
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

  const closeGuardedActionForCorrection = useCallback(() => {
    if (guardedActionLabel === '실험 컨텍스트 전환') {
      setDeferredJobTransitionTarget(requestedJobIdRef.current);
    }
    closeGuardedAction();
  }, [closeGuardedAction, guardedActionLabel]);

  const requestGuardedAction = useCallback((label: string, action: () => void | Promise<void>) => {
    if (pendingActionRef.current !== null) return;

    if (!hasUnsavedChanges) {
      void action();
      return;
    }

    guardedActionOpenerRef.current = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    guardedActionRef.current = action;
    setGuardedActionLabel(label);
  }, [hasUnsavedChanges]);

  useEffect(() => {
    if (requestedJobId === activeJobIdRef.current) {
      setDeferredJobTransitionTarget(null);
      if (guardedActionLabel === '실험 컨텍스트 전환') {
        closeGuardedAction();
      }
      return;
    }
    if (deferredJobTransitionTarget === requestedJobId) return;
    if (guardedActionLabel !== null) return;

    const sourceJobId = activeJobIdRef.current;
    const sourceGeneration = activeJobContextGenerationRef.current;
    const applyLatestRequestedJob = () => {
      if (
        activeJobIdRef.current !== sourceJobId
        || activeJobContextGenerationRef.current !== sourceGeneration
      ) return;

      const latestJobId = requestedJobIdRef.current;
      if (latestJobId === sourceJobId) return;
      activeJobContextGenerationRef.current += 1;
      activeJobIdRef.current = latestJobId;
      setDeferredJobTransitionTarget(null);
      setActiveJobId(latestJobId);
      if (isExperimenterModeRef.current) setSelectedFormId(null);
    };

    requestGuardedAction('실험 컨텍스트 전환', applyLatestRequestedJob);
  }, [
    activeJobId,
    closeGuardedAction,
    deferredJobTransitionTarget,
    guardedActionLabel,
    jobTransitionRetryKey,
    pendingAction,
    requestGuardedAction,
    requestedJobId,
  ]);

  const continueGuardedAction = useCallback(async () => {
    const action = guardedActionRef.current;
    closeGuardedAction(false);
    await action?.();
  }, [closeGuardedAction]);

  const discardUnsavedChangesAndContinue = useCallback(async () => {
    if (hasFormDraftConflict) reloadServerFormDraft();
    if (hasColumnDraftConflict) reloadServerColumnDrafts();
    setFormDraft(createFormDraft(selectedForm));
    setColumnDrafts(createColumnDrafts(selectedForm?.columns ?? []));
    setNewColumnDraft(createNewColumnDraft());
    reloadServerRowsForCurrentSchema();
    await continueGuardedAction();
  }, [
    continueGuardedAction,
    hasColumnDraftConflict,
    hasFormDraftConflict,
    reloadServerColumnDrafts,
    reloadServerFormDraft,
    reloadServerRowsForCurrentSchema,
    selectedForm,
  ]);

  const saveUnsavedChangesBeforeAction = useCallback(async (action: () => void | Promise<void>) => {
    if (isSelectedFormMissing) {
      setError(new Error('원본 시트가 서버에서 삭제되어 변경 내용을 저장할 수 없습니다. 초안을 버린 뒤 이동하세요.'));
      closeGuardedActionForCorrection();
      return;
    }
    if (!selectedForm) {
      if (hasUnsavedChanges) {
        setError(new Error('원본 시트가 서버에 없어 변경 내용을 저장할 수 없습니다. 초안을 버린 뒤 이동하세요.'));
        closeGuardedActionForCorrection();
        return;
      }
      await action();
      return;
    }

    if (hasFormDraftConflict || hasColumnDraftConflict) {
      setError(new Error('서버에서도 시트 또는 질문 구성이 변경되었습니다. 로컬 초안 또는 서버 값을 먼저 선택하세요.'));
      closeGuardedActionForCorrection();
      return;
    }
    if (hasRowSchemaConflict) {
      setError(new Error('서버에서 질문 구성이 변경되었습니다. 질문 구성 충돌을 먼저 확인하세요.'));
      closeGuardedActionForCorrection();
      return;
    }
    if (hasUnsavedFormChanges && !formDraft.name.trim()) {
      setError(new Error('Sheet 이름을 입력하세요.'));
      closeGuardedActionForCorrection();
      return;
    }
    if ((hasUnsavedColumnChanges || hasUnsavedNewColumnChanges) && hasUnsavedRowChanges) {
      setError(new Error('질문 구성과 응답을 동시에 저장할 수 없습니다. 질문을 먼저 저장한 뒤 응답 초안을 확인하세요.'));
      closeGuardedActionForCorrection();
      return;
    }
    if (orphanedColumnDraftIds.length > 0) {
      setError(new Error('서버에서 삭제된 질문 초안은 같은 ID로 저장할 수 없습니다. 서버 질문 구성을 적용하거나 새 질문으로 다시 작성하세요.'));
      closeGuardedActionForCorrection();
      return;
    }

    const projectedColumnNames = orderedColumns.map((column) => {
      const draft = columnDrafts[column.columnId];
      return (draft?.name ?? column.name).trim();
    });
    if (projectedColumnNames.some(name => name.length === 0)) {
      setError(new Error('모든 질문 이름을 입력하세요.'));
      closeGuardedActionForCorrection();
      return;
    }
    if (hasUnsavedNewColumnChanges && !newColumnDraft.name.trim()) {
      setError(new Error('새 질문 이름을 입력하세요.'));
      closeGuardedActionForCorrection();
      return;
    }
    const allProjectedColumnNames = [
      ...projectedColumnNames,
      ...(hasUnsavedNewColumnChanges ? [newColumnDraft.name.trim()] : []),
    ].map(getColumnNameKey);
    if (new Set(allProjectedColumnNames).size !== allProjectedColumnNames.length) {
      setError(new Error('질문 이름은 시트 안에서 중복될 수 없습니다.'));
      closeGuardedActionForCorrection();
      return;
    }

    const unresolvedConflictRowId = [...dirtyRowIds].find(rowId => rowConflicts[rowId]);
    if (unresolvedConflictRowId) {
      const conflict = rowConflicts[unresolvedConflictRowId];
      const message = conflict.kind === 'deleted'
        ? '서버에서 삭제된 응답 초안이 있습니다. 복구하거나 초안을 버린 뒤 다시 시도하세요.'
        : '서버에서도 변경된 응답이 있습니다. 로컬 또는 서버 값을 선택한 뒤 다시 시도하세요.';
      setRowSaveErrors(previous => ({ ...previous, [unresolvedConflictRowId]: message }));
      setError(new Error(message));
      closeGuardedActionForCorrection();
      return;
    }

    const dirtyRows = [...dirtyRowIds]
      .map(rowId => rowDraftSourceRows[rowId])
      .filter((row): row is FeedbackFormRow => !!row && canEditFeedbackRow(row, user));
    if (dirtyRows.length !== dirtyRowIds.size) {
      setError(new Error('저장할 응답의 서버 기준 정보를 확인할 수 없습니다. 서버 값을 다시 불러오세요.'));
      closeGuardedActionForCorrection();
      return;
    }
    const invalidDirtyRow = dirtyRows.find(row => {
      const draft = rowValueDrafts[row.rowId] ?? createRowDraft(orderedColumns, row);
      return !hasRequiredRowValues(orderedColumns, draft)
        || Object.keys(getNonEmptyRowValues(orderedColumns, draft)).length === 0;
    });
    if (invalidDirtyRow) {
      const message = '수정 중인 응답의 필수 값을 확인하세요.';
      setRowSaveErrors(prev => ({ ...prev, [invalidDirtyRow.rowId]: message }));
      setError(new Error(message));
      closeGuardedActionForCorrection();
      return;
    }
    if (hasNewRowDraft && (!activeJobId || !hasRequiredRowValues(orderedColumns, newRowDraft))) {
      setError(new Error('새 응답의 실험 컨텍스트와 필수 값을 확인하세요.'));
      closeGuardedActionForCorrection();
      return;
    }

    const pendingActionKey = 'save-unsaved-changes';
    if (!beginPendingAction(pendingActionKey)) return;
    setError(null);
    let latestForm = selectedForm;
    let managerMutationSucceeded = false;
    let schemaMutationSucceeded = false;
    try {
      await assertFreshFeedbackFormBaseline(selectedForm.formId, {
        form: hasUnsavedFormChanges,
        columns: hasUnsavedColumnChanges
          || hasUnsavedNewColumnChanges
          || hasUnsavedRowChanges,
      });
      if (hasUnsavedFormChanges) {
        latestForm = await updateFeedbackForm(selectedForm.formId, {
          name: formDraft.name.trim(),
          description: formDraft.description.trim() || null,
        });
        managerMutationSucceeded = true;
      }
      for (const columnId of dirtyColumnIds) {
        const draft = columnDrafts[columnId];
        if (!draft) continue;
        latestForm = await updateFeedbackFormColumn(selectedForm.formId, columnId, {
          name: draft.name.trim(),
          dataType: draft.dataType,
          isRequired: draft.isRequired,
          displayOrder: draft.displayOrder,
        });
        managerMutationSucceeded = true;
        schemaMutationSucceeded = true;
      }
      if (hasUnsavedNewColumnChanges) {
        const nextDisplayOrder = latestForm.columns.reduce(
          (max, column) => Math.max(max, column.displayOrder),
          0,
        ) + 10;
        latestForm = await createFeedbackFormColumn(selectedForm.formId, {
          name: newColumnDraft.name.trim(),
          dataType: newColumnDraft.dataType,
          isRequired: newColumnDraft.isRequired,
          displayOrder: nextDisplayOrder,
        });
        managerMutationSucceeded = true;
        schemaMutationSucceeded = true;
      }
      if (managerMutationSucceeded) {
        commitFormServerSnapshot(latestForm);
        commitColumnServerSnapshot(latestForm.columns);
        setNewColumnDraft(createNewColumnDraft());
        await publishFormSnapshot(latestForm);
        if (schemaMutationSucceeded) await invalidateFormRows(selectedForm.formId);
      }

      for (const row of dirtyRows) {
        const draft = rowValueDrafts[row.rowId] ?? createRowDraft(orderedColumns, row);
        try {
          await assertFreshFeedbackRowBaseline(selectedForm.formId, row);
          const savedRow = await updateFeedbackFormRow(selectedForm.formId, row.rowId, {
            values: getAllRowValues(orderedColumns, draft),
          });
          applySavedRowSnapshot(savedRow);
        } catch (rowError) {
          setRowSaveErrors(prev => ({
            ...prev,
            [row.rowId]: getErrorMessage(rowError, '이 응답을 저장하지 못했습니다.'),
          }));
          throw rowError;
        }
      }
      if (hasNewRowDraft) {
        const createdRow = await createFeedbackFormRow(selectedForm.formId, {
          jobId: activeJobId,
          values: getAllRowValues(orderedColumns, newRowDraft),
        });
        applySavedRowSnapshot(createdRow);
      }
      await invalidateFormRows(selectedForm.formId);
      setNewRowDraft(createRowDraft(orderedColumns, null));
      finishPendingAction(pendingActionKey);
      await action();
    } catch (actionError) {
      if (managerMutationSucceeded) {
        try {
          await publishFormSnapshot(latestForm);
          if (schemaMutationSucceeded) await invalidateFormRows(selectedForm.formId);
        } catch {
          // The canonical mutation response was already written to the detail cache.
          // A later focus/manual refresh will retry the failed invalidation.
        }
      }
      setError(actionError);
      closeGuardedActionForCorrection();
    } finally {
      finishPendingAction(pendingActionKey);
    }
  }, [
    activeJobId,
    applySavedRowSnapshot,
    assertFreshFeedbackFormBaseline,
    assertFreshFeedbackRowBaseline,
    beginPendingAction,
    closeGuardedActionForCorrection,
    columnDrafts,
    commitColumnServerSnapshot,
    commitFormServerSnapshot,
    dirtyColumnIds,
    dirtyRowIds,
    formDraft.description,
    formDraft.name,
    hasColumnDraftConflict,
    hasNewRowDraft,
    hasFormDraftConflict,
    hasRowSchemaConflict,
    hasUnsavedColumnChanges,
    hasUnsavedFormChanges,
    hasUnsavedNewColumnChanges,
    hasUnsavedRowChanges,
    hasUnsavedChanges,
    invalidateFormRows,
    isSelectedFormMissing,
    newColumnDraft,
    newRowDraft,
    orderedColumns,
    orphanedColumnDraftIds,
    publishFormSnapshot,
    rowConflicts,
    rowDraftSourceRows,
    rowValueDrafts,
    selectedForm,
    finishPendingAction,
    user,
  ]);

  const saveUnsavedChangesAndContinue = useCallback(async () => {
    await saveUnsavedChangesBeforeAction(continueGuardedAction);
  }, [continueGuardedAction, saveUnsavedChangesBeforeAction]);

  const switchFeedbackForm = useCallback((formId: string) => {
    if (formId === selectedFormId || pendingActionRef.current !== null) return;

    const switchForm = () => {
      setNewColumnDraft(createNewColumnDraft());
      setIsColumnEditorOpen(false);
      setSelectedFormId(formId);
    };
    requestGuardedAction('시트 전환', switchForm);
  }, [requestGuardedAction, selectedFormId]);

  useEffect(() => {
    if (!formsQuery.isSuccess || pendingAction === 'delete-form') return;
    if (selectedFormId && forms.some(form => form.formId === selectedFormId)) return;
    if (selectedFormId && hasUnsavedChanges) return;

    const fallbackFormId = isExperimenterMode ? null : forms[0]?.formId ?? null;
    setNewColumnDraft(createNewColumnDraft());
    setIsColumnEditorOpen(false);
    if (selectedFormId !== fallbackFormId) setSelectedFormId(fallbackFormId);
  }, [
    forms,
    formsQuery.isSuccess,
    hasUnsavedChanges,
    isExperimenterMode,
    pendingAction,
    selectedFormId,
  ]);

  const discardMissingFormDraftsAndSelectFallback = useCallback(() => {
    if (!isSelectedFormMissing) return;

    rowDraftContextRef.current = '';
    rowSchemaSignatureRef.current = '';
    rowServerBaselineSignaturesRef.current = new Map();
    rowValueDraftsRef.current = {};
    rowDraftSourceRowsRef.current = {};
    dirtyRowIdsRef.current = new Set();
    rowConflictsRef.current = {};
    setFormDraft(createFormDraft(null));
    setColumnDrafts({});
    setNewColumnDraft(createNewColumnDraft());
    setIsColumnEditorOpen(false);
    setNewRowDraft({});
    setRowValueDrafts({});
    setRowDraftSourceRows({});
    setDirtyRowIds(new Set());
    setRowConflicts({});
    setRowSaveErrors({});
    setHasRowSchemaConflict(false);
    setSelectedFormId(isExperimenterMode ? null : forms[0]?.formId ?? null);
  }, [forms, isExperimenterMode, isSelectedFormMissing]);

  const removeRow = async (row: FeedbackFormRow) => {
    if (!selectedForm || !canEditFeedbackRow(row, user)) return;
    if (!requireAvailableSelectedForm()) return;
    if (pendingActionRef.current !== null) return;
    if (!window.confirm('이 응답을 삭제할까요?')) return;

    const action = `delete-row:${row.rowId}`;
    if (!beginPendingAction(action)) return;
    setError(null);
    try {
      await assertFreshFeedbackRowBaseline(selectedForm.formId, row);
      await deleteFeedbackFormRow(selectedForm.formId, row.rowId);
      queryClient.removeQueries({
        queryKey: buildFeedbackFormQueryKeys.row(selectedForm.formId, row.rowId),
        exact: true,
      });
      updateCurrentRowsSnapshot((previous) => previous.filter(item => item.rowId !== row.rowId));
      const nextDrafts = { ...rowValueDraftsRef.current };
      const nextSources = { ...rowDraftSourceRowsRef.current };
      const nextDirtyIds = new Set(dirtyRowIdsRef.current);
      const nextConflicts = { ...rowConflictsRef.current };
      delete nextDrafts[row.rowId];
      delete nextSources[row.rowId];
      nextDirtyIds.delete(row.rowId);
      delete nextConflicts[row.rowId];
      rowValueDraftsRef.current = nextDrafts;
      rowDraftSourceRowsRef.current = nextSources;
      dirtyRowIdsRef.current = nextDirtyIds;
      rowConflictsRef.current = nextConflicts;
      rowServerBaselineSignaturesRef.current.delete(row.rowId);
      setRowValueDrafts(nextDrafts);
      setRowDraftSourceRows(nextSources);
      setDirtyRowIds(nextDirtyIds);
      setRowConflicts(nextConflicts);
      await invalidateFormRows(selectedForm.formId);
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

        {displayedError !== null && (
          <ApiErrorNotice error={displayedError} showDetails audience="admin" />
        )}

        {isSelectedFormMissing && hasUnsavedChanges && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>편집 중인 시트가 서버에서 삭제되었습니다</AlertTitle>
            <AlertDescription className="space-y-3">
              <p>
                현재 시트의 로컬 초안은 보존했지만 원본이 없어 저장할 수 없습니다.
                초안을 버리기 전에는 다른 시트로 자동 전환하지 않습니다.
              </p>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={!!pendingAction}
                onClick={() => {
                  if (window.confirm('삭제된 시트의 로컬 초안을 버리고 다른 시트로 이동할까요?')) {
                    discardMissingFormDraftsAndSelectFallback();
                  }
                }}
              >
                초안 버리고 이동
              </Button>
            </AlertDescription>
          </Alert>
        )}

        {!isExperimenterMode && (hasFormDraftConflict || hasColumnDraftConflict) && (
          <Alert>
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>서버의 시트 정보가 변경되었습니다</AlertTitle>
            <AlertDescription className="space-y-3">
              <p>
                저장하지 않은 시트·질문 초안은 유지했습니다. 어느 값을 기준으로 편집을 계속할지 먼저 선택하세요.
                {orphanedColumnDraftIds.length > 0 && ' 서버에서 삭제된 질문은 같은 ID로 다시 저장할 수 없어 서버 값 적용만 가능합니다.'}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={hasColumnDraftConflict && orphanedColumnDraftIds.length > 0}
                  onClick={() => {
                    if (hasFormDraftConflict) keepLocalFormDraft();
                    if (hasColumnDraftConflict) keepLocalColumnDrafts();
                  }}
                >
                  로컬 초안 유지
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    if (hasFormDraftConflict) reloadServerFormDraft();
                    if (hasColumnDraftConflict) reloadServerColumnDrafts();
                  }}
                >
                  서버 값 적용
                </Button>
              </div>
            </AlertDescription>
          </Alert>
        )}

        {requestedJobId !== activeJobId && (
          <Alert>
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>실험 컨텍스트 전환이 보류되었습니다</AlertTitle>
            <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
              <span>
                현재 편집과 저장은 Job <code>{activeJobId || '(없음)'}</code>에 고정되어 있습니다.
                요청된 Job <code>{requestedJobId || '(없음)'}</code>으로 이동하려면 전환 결정을 다시 여세요.
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!!pendingAction || guardedActionLabel === '실험 컨텍스트 전환'}
                onClick={() => {
                  setDeferredJobTransitionTarget(null);
                  setJobTransitionRetryKey(current => current + 1);
                }}
              >
                전환 결정
              </Button>
            </AlertDescription>
          </Alert>
        )}

        {hasRowSchemaConflict && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>편집 중 질문 구성이 변경되었습니다</AlertTitle>
            <AlertDescription className="space-y-3">
              <p>
                서버의 최신 질문 구성은 화면에 반영했지만, 작성 중인 응답 초안은 유지했습니다.
                삭제된 질문의 값은 저장할 수 없으므로 적용 방식을 명시적으로 선택하세요.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!!pendingAction}
                  onClick={keepLocalDraftsForCurrentSchema}
                >
                  로컬 응답 초안 유지
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  disabled={!!pendingAction}
                  onClick={reloadServerRowsForCurrentSchema}
                >
                  서버 값 적용하고 초안 버리기
                </Button>
              </div>
            </AlertDescription>
          </Alert>
        )}

        {rowConflictCount > 0 && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>서버와 충돌한 응답이 {rowConflictCount}개 있습니다</AlertTitle>
            <AlertDescription>
              각 응답에서 로컬 초안을 유지할지, 서버 값을 적용할지 먼저 선택해야 저장하거나 화면을 전환할 수 있습니다.
            </AlertDescription>
          </Alert>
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
                <FileSpreadsheet className="h-4 w-4 text-primary" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-[var(--pfm-text,#132238)]">
                  {isExperimenterMode ? '피드백 시트 선택' : 'Sheets'}
                </h2>
              </div>
              {loadingForms && <Loader2 className="h-4 w-4 animate-spin text-[var(--pfm-text-muted,#5d6b7c)] motion-reduce:animate-none" />}
            </div>
            <div className={cn(
              'max-h-[420px] overflow-y-auto',
              embedded ? 'p-0 md:space-y-2 md:p-2' : 'space-y-2 p-2',
            )}>
              {forms.length === 0 && !loadingForms ? (
                <p className="px-3 py-4 text-xs text-[var(--pfm-text-muted,#5d6b7c)]">생성된 sheet가 없습니다.</p>
              ) : (
                forms.map((form, index) => (
                  <React.Fragment key={form.formId}>
                  <button
                    key={form.formId}
                    type="button"
                    disabled={!!pendingAction}
                    className={cn(
                      'grid w-full grid-cols-[32px_minmax(0,1fr)] overflow-hidden rounded-[var(--pfm-radius-control,8px)] border text-left text-xs transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pfm-primary,#07539a)]',
                      embedded && 'hidden md:grid',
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
                  {embedded && (
                    <div className="md:hidden">
                      <MobileExpandableListItem
                        density="compact"
                        detailsPresentation="attached-card"
                        itemValue={form.formId}
                        triggerLabel={`${form.name} details`}
                        summary={<p className="truncate font-semibold text-sm">{form.name}</p>}
                        details={(
                          <dl className="grid gap-3 text-sm">
                            <div>
                              <dt className="text-xs text-[var(--pfm-text-muted,#5d6b7c)]">Description</dt>
                              <dd className="mt-1 break-words">{form.description || '-'}</dd>
                            </div>
                            <div>
                              <dt className="text-xs text-[var(--pfm-text-muted,#5d6b7c)]">Sheet ID</dt>
                              <dd className="mt-1 break-all font-mono text-xs">{form.formId}</dd>
                            </div>
                          </dl>
                        )}
                      >
                        <div className="flex justify-end border-t pt-3">
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            className="h-9 w-9"
                            disabled={!!pendingAction}
                            aria-label={`${form.name} select`}
                            title="Select sheet"
                            onClick={() => switchFeedbackForm(form.formId)}
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                        </div>
                      </MobileExpandableListItem>
                    </div>
                  )}
                  </React.Fragment>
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
                    <PencilLine className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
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
                    {hasUnsavedChanges && (
                      <Badge className="bg-amber-100 text-amber-900 hover:bg-amber-100" role="status">
                        저장하지 않은 변경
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
                        disabled={!!pendingAction || isSelectedFormMissing}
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
                        disabled={!!pendingAction || isSelectedFormMissing}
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
                                disabled={!!pendingAction || isSelectedFormMissing}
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
                                disabled={!!pendingAction || isSelectedFormMissing}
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
                            disabled={!!pendingAction || isSelectedFormMissing || !newColumnDraft.name.trim()}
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
                          <Send className="h-4 w-4 text-primary" aria-hidden="true" />
                          <h3 className="text-base font-semibold text-[var(--pfm-text,#132238)]">새 응답 작성</h3>
                        </div>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        className="h-9 rounded-[var(--pfm-radius-control,8px)] bg-[var(--pfm-primary,#07539a)] text-xs font-semibold text-white hover:brightness-95 [@media(pointer:coarse)]:h-11"
                        disabled={!!pendingAction || isSelectedFormMissing || hasRowSchemaConflict || !activeJobId || orderedColumns.length === 0}
                        onClick={() => void saveNewRow()}
                      >
                        {pendingAction === 'save-row' ? <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" /> : <Check className="h-3.5 w-3.5" />}
                        추가
                      </Button>
                    </div>
                  </div>

                  {orderedColumns.map((column, columnIndex) => {
                    const cellLabel = `${getSpreadsheetColumnLabel(columnIndex)}${displayedRows.length + 2}`;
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
                      <ListChecks className="h-4 w-4 text-primary" aria-hidden="true" />
                      <h3 className="text-base font-semibold text-[var(--pfm-text,#132238)]">응답</h3>
                    </div>
                  </div>

                  {displayedRows.length === 0 ? (
                    <p className="px-5 py-8 text-sm text-[var(--pfm-text-muted,#5d6b7c)]">저장된 응답이 없습니다.</p>
                  ) : (
                    <div className="space-y-3 bg-[var(--pfm-surface-subtle,#f7f9fc)] p-3 sm:p-4">
                      {displayedRows.map((row, rowIndex) => {
                        const canEditRow = canEditFeedbackRow(row, user);
                        const draft = rowValueDrafts[row.rowId] ?? createRowDraft(orderedColumns, row);
                        const rowIsDirty = dirtyRowIds.has(row.rowId);
                        const rowConflict = rowConflicts[row.rowId];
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
                                  {rowConflict?.kind === 'updated' && <Badge variant="destructive">server changed</Badge>}
                                  {rowConflict?.kind === 'deleted' && <Badge variant="destructive">server deleted</Badge>}
                                </div>
                              </div>
                              {canEditRow && (
                                <div className="flex shrink-0 items-center gap-1">
                                  {rowConflict?.kind === 'updated' ? (
                                    <>
                                      <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        disabled={!!pendingAction}
                                        onClick={() => keepLocalRowChanges(row.rowId)}
                                      >
                                        로컬 유지
                                      </Button>
                                      <Button
                                        type="button"
                                        variant="destructive"
                                        size="sm"
                                        disabled={!!pendingAction}
                                        onClick={() => reloadServerRowDraft(row.rowId)}
                                      >
                                        서버 값 적용
                                      </Button>
                                    </>
                                  ) : rowConflict?.kind === 'deleted' ? (
                                    <>
                                      <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        disabled={!!pendingAction || isSelectedFormMissing || hasRowSchemaConflict}
                                        onClick={() => void restoreDeletedRow(row.rowId)}
                                      >
                                        {pendingAction === `restore-row:${row.rowId}` && <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" />}
                                        새 응답으로 복구
                                      </Button>
                                      <Button
                                        type="button"
                                        variant="destructive"
                                        size="sm"
                                        disabled={!!pendingAction}
                                        onClick={() => reloadServerRowDraft(row.rowId)}
                                      >
                                        초안 버리기
                                      </Button>
                                    </>
                                  ) : (
                                    <>
                                      <Button
                                        type="button"
                                        variant={rowIsDirty ? 'default' : 'outline'}
                                        size="sm"
                                        className={cn(
                                          'h-8 rounded-[var(--pfm-radius-control,8px)] px-3 text-xs [@media(pointer:coarse)]:h-11',
                                          rowIsDirty && 'bg-[var(--pfm-primary,#07539a)] text-white hover:brightness-95',
                                        )}
                                        disabled={!rowIsDirty || !!pendingAction || isSelectedFormMissing || hasRowSchemaConflict}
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
                                        disabled={!!pendingAction || isSelectedFormMissing}
                                        onClick={() => void removeRow(row)}
                                      >
                                        {pendingAction === `delete-row:${row.rowId}` ? <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" /> : <Trash2 className="h-3.5 w-3.5" />}
                                      </Button>
                                    </>
                                  )}
                                </div>
                              )}
                            </div>
                            {rowConflict && (
                              <p className="border-b border-red-100 bg-red-50 px-4 py-2 text-[11px] text-destructive" role="alert">
                                {rowConflict.kind === 'deleted'
                                  ? '서버에서 이 응답이 삭제되었습니다. 초안은 보존되어 있으며 새 응답으로 복구하거나 버릴 수 있습니다.'
                                  : '편집을 시작한 뒤 서버 값도 변경되었습니다. 로컬 초안을 유지할지 서버 값으로 되돌릴지 선택하세요.'}
                              </p>
                            )}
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
          if (!open && pendingAction !== 'save-unsaved-changes') {
            closeGuardedActionForCorrection();
          }
        }}
      >
        <AlertDialogContent
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            restoreGuardedActionFocus();
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>저장하지 않은 변경이 있습니다</AlertDialogTitle>
            <AlertDialogDescription>
              {guardedActionLabel} 전에 시트·질문·응답 변경을 저장하거나 버릴지 선택하세요. 취소하면 현재 입력값을 그대로 유지합니다.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950" role="status">
            시트 정보 {hasUnsavedFormChanges ? '1개' : '0개'}, 질문 {dirtyColumnIds.length + (hasUnsavedNewColumnChanges ? 1 : 0)}개,
            응답 {dirtyRowIds.size + (hasNewRowDraft ? 1 : 0)}개가 저장되지 않았습니다.
          </div>
          <AlertDialogFooter className="sm:flex-wrap">
            <AlertDialogCancel className="[@media(pointer:coarse)]:min-h-11" disabled={pendingAction === 'save-unsaved-changes'}>
              계속 편집
            </AlertDialogCancel>
            <Button
              type="button"
              variant="outline"
              className="[@media(pointer:coarse)]:min-h-11"
              disabled={pendingAction === 'save-unsaved-changes'}
              onClick={() => void discardUnsavedChangesAndContinue()}
            >
              변경 버리기
            </Button>
            <AlertDialogAction
              className="[@media(pointer:coarse)]:min-h-11"
              disabled={pendingAction === 'save-unsaved-changes'}
              onClick={(event) => {
                event.preventDefault();
                void saveUnsavedChangesAndContinue();
              }}
            >
              {pendingAction === 'save-unsaved-changes' && <Loader2 className="mr-2 h-4 w-4 animate-spin motion-reduce:animate-none" />}
              저장 후 계속
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  );
}
