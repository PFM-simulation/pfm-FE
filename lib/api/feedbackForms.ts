import { apiRequest } from '../apiClient';
import type { ApiErrorCode } from './errors';
import { encodePathSegment, withQuery } from './http';

export type FeedbackBoardKind = 'feedback' | 'experiment';

export type FeedbackRole = 'admin' | 'kmu_cmsl';
export type FeedbackColumnDataType = 'text' | 'number' | 'boolean' | 'datetime' | 'json' | 'file';
export type FeedbackAllowedRole = 'USER' | 'ADMIN' | 'KMU_CMSL';
export type FeedbackIssueStatus = 'open' | 'closed' | 'emergency_error';

export interface FeedbackFormColumn {
  columnId: string;
  name: string;
  dataType: FeedbackColumnDataType;
  description: string | null;
  isRequired: boolean;
  displayOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface FeedbackForm {
  boardKind?: FeedbackBoardKind;
  allowedRoles: FeedbackAllowedRole[];
  formId: string;
  folderId: string;
  name: string;
  description: string | null;
  createdBy: string;
  updatedBy: string;
  columns: FeedbackFormColumn[];
  createdAt: string;
  updatedAt: string;
}

export interface FeedbackFormRow {
  rowId: string;
  formId: string;
  authorUserId: string;
  /** Server-owned display name snapshot, not an ownership identifier. */
  authorUserName: string;
  values: Record<string, string>;
  status: FeedbackIssueStatus;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedFeedbackResponse<TItem> {
  items: TItem[];
  page: number;
  size: number;
  total: number;
}

export interface ListFeedbackFormsParams {
  boardKind?: FeedbackBoardKind;
  page?: number;
  size?: number;
}

export interface CreateFeedbackFormBody {
  boardKind?: FeedbackBoardKind;
  allowedRoles?: FeedbackAllowedRole[];
  name: string;
  description?: string | null;
}

export interface UpdateFeedbackFormBody {
  allowedRoles?: FeedbackAllowedRole[];
  name?: string;
  description?: string | null;
}

export interface DeleteFeedbackFormResponse {
  formId: string;
  deleted: boolean;
}

export interface CreateFeedbackFormColumnBody {
  name: string;
  dataType?: FeedbackColumnDataType;
  description?: string | null;
  isRequired?: boolean;
  displayOrder?: number;
}

export interface UpdateFeedbackFormColumnBody {
  name?: string;
  dataType?: FeedbackColumnDataType;
  description?: string | null;
  isRequired?: boolean;
  displayOrder?: number;
}

export interface DeleteFeedbackFormColumnResponse {
  formId: string;
  columnId: string;
  deleted: boolean;
}

export interface ListFeedbackFormRowsParams {
  page?: number;
  size?: number;
  authorUserId?: string;
}

export interface CreateFeedbackFormRowBody {
  values: Record<string, string>;
  linkedSessionId?: string;
  shareExecutionFiles?: boolean;
}

export interface UpdateFeedbackFormRowBody {
  values: Record<string, string>;
}

export interface DeleteFeedbackFormRowResponse {
  formId: string;
  rowId: string;
  deleted: boolean;
}

export const FEEDBACK_FORM_PAGE_SIZE = 20;
export const FEEDBACK_FORM_ROW_PAGE_SIZE = 50;

// 서버 page size 상한(100)과 폭주 방지용 최대 순회 페이지 수.
const FEEDBACK_FORM_MAX_PAGE_SIZE = 100;
const FEEDBACK_FORM_MAX_TRAVERSED_PAGES = 50;

type FeedbackTraversalResource = 'forms' | 'rows';

type FeedbackTraversalMismatchReason =
  | 'invalid-page-shape'
  | 'page-mismatch'
  | 'page-size-mismatch'
  | 'total-mismatch'
  | 'item-count-mismatch'
  | 'invalid-item-id'
  | 'duplicate-item-id'
  | 'traversal-limit-exceeded';

interface FeedbackTraversalMismatchDetails {
  reason: FeedbackTraversalMismatchReason;
  expectedPage?: number;
  actualPage?: unknown;
  expectedSize?: number;
  actualSize?: unknown;
  actualTotal?: unknown;
  expectedItemCount?: number;
  actualItemCount?: unknown;
}

interface FeedbackTraversalPage<TItem> {
  items: TItem[];
  page: number;
  size: number;
  total: number;
}

/**
 * 전체 목록이 필요하지만 안전 순회 한도 안에서 서버의 total을 충족하지 못한 경우다.
 * 부분 배열을 정상 데이터로 게시하지 않도록 안정적인 code와 사용자용 메시지를 유지한다.
 */
export class FeedbackTraversalIncompleteError extends Error {
  readonly code = 'FEEDBACK_PAGINATION_INCOMPLETE' satisfies ApiErrorCode;
  readonly status = 502;
  readonly details: Record<string, unknown>;

  constructor(
    resource: FeedbackTraversalResource,
    collectedCount: number,
    expectedTotal: number,
    mismatch: FeedbackTraversalMismatchDetails = { reason: 'item-count-mismatch' },
  ) {
    super('Feedback 데이터를 완전히 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.');
    this.name = 'FeedbackTraversalIncompleteError';
    this.details = {
      resource,
      collectedCount,
      expectedTotal,
      maxTraversedPages: FEEDBACK_FORM_MAX_TRAVERSED_PAGES,
      retryable: false,
      ...mismatch,
    };
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isNonNegativeSafeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function isPositiveSafeInteger(value: unknown): value is number {
  return isNonNegativeSafeInteger(value) && value > 0;
}

function throwFeedbackTraversalIncomplete(
  resource: FeedbackTraversalResource,
  collectedCount: number,
  expectedTotal: number,
  mismatch: FeedbackTraversalMismatchDetails,
): never {
  throw new FeedbackTraversalIncompleteError(
    resource,
    collectedCount,
    expectedTotal,
    mismatch,
  );
}

function parseFeedbackTraversalPage<TItem>(
  candidate: unknown,
  resource: FeedbackTraversalResource,
  collectedCount: number,
  expectedPage: number,
  expectedSize: number,
  expectedTotal: number | null,
): FeedbackTraversalPage<TItem> {
  if (
    !isRecord(candidate)
    || !Array.isArray(candidate.items)
    || !isPositiveSafeInteger(candidate.page)
    || !isPositiveSafeInteger(candidate.size)
    || !isNonNegativeSafeInteger(candidate.total)
  ) {
    throwFeedbackTraversalIncomplete(
      resource,
      collectedCount,
      expectedTotal ?? 0,
      { reason: 'invalid-page-shape' },
    );
  }
  if (candidate.page !== expectedPage) {
    throwFeedbackTraversalIncomplete(resource, collectedCount, expectedTotal ?? candidate.total, {
      reason: 'page-mismatch',
      expectedPage,
      actualPage: candidate.page,
    });
  }
  if (candidate.size !== expectedSize) {
    throwFeedbackTraversalIncomplete(resource, collectedCount, expectedTotal ?? candidate.total, {
      reason: 'page-size-mismatch',
      expectedSize,
      actualSize: candidate.size,
    });
  }
  if (expectedTotal !== null && candidate.total !== expectedTotal) {
    throwFeedbackTraversalIncomplete(resource, collectedCount, expectedTotal, {
      reason: 'total-mismatch',
      actualTotal: candidate.total,
    });
  }

  const stableTotal = expectedTotal ?? candidate.total;
  const firstItemOffset = (expectedPage - 1) * expectedSize;
  const expectedItemCount = Math.max(
    0,
    Math.min(expectedSize, stableTotal - firstItemOffset),
  );
  if (candidate.items.length !== expectedItemCount) {
    throwFeedbackTraversalIncomplete(resource, collectedCount, stableTotal, {
      reason: 'item-count-mismatch',
      expectedItemCount,
      actualItemCount: candidate.items.length,
    });
  }

  return {
    items: candidate.items as TItem[],
    page: candidate.page,
    size: candidate.size,
    total: candidate.total,
  };
}

async function collectAllFeedbackPages<TItem>(
  resource: FeedbackTraversalResource,
  loadPage: (page: number, size: number) => Promise<unknown>,
  getItemId: (item: unknown) => unknown,
): Promise<TItem[]> {
  const collected: TItem[] = [];
  const seenItemIds = new Set<string>();
  let expectedTotal: number | null = null;

  for (let page = 1; page <= FEEDBACK_FORM_MAX_TRAVERSED_PAGES; page += 1) {
    const response = parseFeedbackTraversalPage<TItem>(
      await loadPage(page, FEEDBACK_FORM_MAX_PAGE_SIZE),
      resource,
      collected.length,
      page,
      FEEDBACK_FORM_MAX_PAGE_SIZE,
      expectedTotal,
    );
    if (expectedTotal === null) {
      expectedTotal = response.total;
      if (
        Math.ceil(expectedTotal / FEEDBACK_FORM_MAX_PAGE_SIZE)
        > FEEDBACK_FORM_MAX_TRAVERSED_PAGES
      ) {
        throwFeedbackTraversalIncomplete(resource, 0, expectedTotal, {
          reason: 'traversal-limit-exceeded',
        });
      }
    }

    for (const item of response.items) {
      const itemId = getItemId(item);
      if (
        typeof itemId !== 'string'
        || !itemId.trim()
        || itemId !== itemId.trim()
      ) {
        throwFeedbackTraversalIncomplete(resource, collected.length, expectedTotal, {
          reason: 'invalid-item-id',
        });
      }
      const normalizedItemId = itemId.trim();
      if (seenItemIds.has(normalizedItemId)) {
        throwFeedbackTraversalIncomplete(resource, collected.length, expectedTotal, {
          reason: 'duplicate-item-id',
        });
      }
      seenItemIds.add(normalizedItemId);
    }
    collected.push(...response.items);

    if (collected.length === expectedTotal) return collected;
  }

  throwFeedbackTraversalIncomplete(resource, collected.length, expectedTotal ?? 0, {
    reason: 'traversal-limit-exceeded',
  });
}

export const buildFeedbackFormQueryKeys = {
  root: ['pfm', 'v2', 'feedbackForms'] as const,
  formsRoot: () => ['pfm', 'v2', 'feedbackForms', 'list'] as const,
  forms: (params: ListFeedbackFormsParams = {}) =>
    ['pfm', 'v2', 'feedbackForms', 'list', 'page', params] as const,
  allForms: () => ['pfm', 'v2', 'feedbackForms', 'list', 'all'] as const,
  formRoot: (formId: string) => ['pfm', 'v2', 'feedbackForms', formId] as const,
  form: (formId: string) => ['pfm', 'v2', 'feedbackForms', formId, 'detail'] as const,
  rowsRoot: (formId: string) => ['pfm', 'v2', 'feedbackForms', formId, 'rows'] as const,
  rows: (formId: string, params: ListFeedbackFormRowsParams = {}) =>
    ['pfm', 'v2', 'feedbackForms', formId, 'rows', 'page', params] as const,
  allRows: (
    formId: string,
    params: Pick<ListFeedbackFormRowsParams, 'authorUserId'> = {},
  ) => ['pfm', 'v2', 'feedbackForms', formId, 'rows', 'all', params] as const,
  row: (formId: string, rowId: string) =>
    ['pfm', 'v2', 'feedbackForms', formId, 'rows', rowId] as const,
};

export function canUseFeedbackFeature(role: string | null | undefined): role is FeedbackRole {
  return role === 'admin' || role === 'kmu_cmsl';
}

export function listFeedbackForms(
  params: ListFeedbackFormsParams = {},
): Promise<PaginatedFeedbackResponse<FeedbackForm>> {
  return apiRequest<PaginatedFeedbackResponse<FeedbackForm>>(
    withQuery('/api/v1/feedback-forms', {
      boardKind: params.boardKind,
      page: params.page,
      size: params.size,
    }),
  );
}

/**
 * 서버 페이지네이션을 total 까지 순회해 모든 feedback form 을 수집한다.
 * 목록이 20건(기본 size)을 초과하면 단일 페이지 조회로는 이후 시트가 조용히
 * 누락되므로, 시트 선택 UI 는 이 함수를 사용한다.
 */
export async function listAllFeedbackForms(boardKind: FeedbackBoardKind = 'feedback'): Promise<FeedbackForm[]> {
  const forms = await collectAllFeedbackPages<FeedbackForm>(
    'forms',
    (page, size) => listFeedbackForms({ page, size, ...(boardKind === 'experiment' ? { boardKind } : {}) }),
    item => isRecord(item) ? item.formId : null,
  );
  return forms.filter(form => (form.boardKind ?? 'feedback') === boardKind);
}

/**
 * 서버 페이지네이션을 total 까지 순회해 조건에 맞는 모든 응답 row 를 수집한다.
 * 실험 대시보드 annotation 매핑과 시트 화면은 부분 페이지만 읽으면 응답이
 * 조용히 누락되므로 이 함수를 사용한다.
 */
export async function listAllFeedbackFormRows(
  formId: string,
  params: Pick<ListFeedbackFormRowsParams, 'authorUserId'> = {},
): Promise<FeedbackFormRow[]> {
  return collectAllFeedbackPages(
    'rows',
    (page, size) => listFeedbackFormRows(formId, { ...params, page, size }),
    item => isRecord(item) ? item.rowId : null,
  );
}

export function createFeedbackForm(body: CreateFeedbackFormBody): Promise<FeedbackForm> {
  return apiRequest<FeedbackForm>('/api/v1/feedback-forms', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function getFeedbackForm(formId: string): Promise<FeedbackForm> {
  return apiRequest<FeedbackForm>(`/api/v1/feedback-forms/${encodePathSegment(formId)}`);
}

export function updateFeedbackForm(
  formId: string,
  body: UpdateFeedbackFormBody,
): Promise<FeedbackForm> {
  return apiRequest<FeedbackForm>(`/api/v1/feedback-forms/${encodePathSegment(formId)}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export function deleteFeedbackForm(formId: string): Promise<DeleteFeedbackFormResponse> {
  return apiRequest<DeleteFeedbackFormResponse>(`/api/v1/feedback-forms/${encodePathSegment(formId)}`, {
    method: 'DELETE',
  });
}

export function createFeedbackFormColumn(
  formId: string,
  body: CreateFeedbackFormColumnBody,
): Promise<FeedbackForm> {
  return apiRequest<FeedbackForm>(`/api/v1/feedback-forms/${encodePathSegment(formId)}/columns`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function updateFeedbackFormColumn(
  formId: string,
  columnId: string,
  body: UpdateFeedbackFormColumnBody,
): Promise<FeedbackForm> {
  return apiRequest<FeedbackForm>(
    `/api/v1/feedback-forms/${encodePathSegment(formId)}/columns/${encodePathSegment(columnId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(body),
    },
  );
}

export function deleteFeedbackFormColumn(
  formId: string,
  columnId: string,
): Promise<DeleteFeedbackFormColumnResponse> {
  return apiRequest<DeleteFeedbackFormColumnResponse>(
    `/api/v1/feedback-forms/${encodePathSegment(formId)}/columns/${encodePathSegment(columnId)}`,
    {
      method: 'DELETE',
    },
  );
}

export function listFeedbackFormRows(
  formId: string,
  params: ListFeedbackFormRowsParams = {},
): Promise<PaginatedFeedbackResponse<FeedbackFormRow>> {
  return apiRequest<PaginatedFeedbackResponse<FeedbackFormRow>>(
    withQuery(`/api/v1/feedback-forms/${encodePathSegment(formId)}/rows`, {
      page: params.page,
      size: params.size,
      authorUserId: params.authorUserId,
    }),
  );
}

export function createFeedbackFormRow(
  formId: string,
  body: CreateFeedbackFormRowBody,
): Promise<FeedbackFormRow> {
  return apiRequest<FeedbackFormRow>(`/api/v1/feedback-forms/${encodePathSegment(formId)}/rows`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function updateFeedbackFormRow(
  formId: string,
  rowId: string,
  body: UpdateFeedbackFormRowBody,
): Promise<FeedbackFormRow> {
  return apiRequest<FeedbackFormRow>(
    `/api/v1/feedback-forms/${encodePathSegment(formId)}/rows/${encodePathSegment(rowId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(body),
    },
  );
}

export function updateFeedbackFormRowStatus(
  formId: string,
  rowId: string,
  status: FeedbackIssueStatus,
): Promise<FeedbackFormRow> {
  return apiRequest<FeedbackFormRow>(
    `/api/v1/feedback-forms/${encodePathSegment(formId)}/rows/${encodePathSegment(rowId)}/status`,
    { method: 'PATCH', body: JSON.stringify({ status }) },
  );
}

export function deleteFeedbackFormRow(
  formId: string,
  rowId: string,
): Promise<DeleteFeedbackFormRowResponse> {
  return apiRequest<DeleteFeedbackFormRowResponse>(
    `/api/v1/feedback-forms/${encodePathSegment(formId)}/rows/${encodePathSegment(rowId)}`,
    {
      method: 'DELETE',
    },
  );
}
