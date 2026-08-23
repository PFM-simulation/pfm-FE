import { apiRequest } from '../apiClient';
import { encodePathSegment, withQuery } from './http';

export type FeedbackRole = 'admin' | 'kmu_cmsl';
export type FeedbackColumnDataType = 'text' | 'number' | 'boolean' | 'datetime' | 'json';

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
  formId: string;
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
  jobId: string;
  values: Record<string, string>;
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
  page?: number;
  size?: number;
}

export interface CreateFeedbackFormBody {
  name: string;
  description?: string | null;
}

export interface UpdateFeedbackFormBody {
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
  jobId?: string;
  authorUserId?: string;
}

export interface CreateFeedbackFormRowBody {
  jobId: string;
  values: Record<string, string>;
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
    params: Pick<ListFeedbackFormRowsParams, 'jobId' | 'authorUserId'> = {},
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
export async function listAllFeedbackForms(): Promise<FeedbackForm[]> {
  const collected: FeedbackForm[] = [];
  let page = 1;

  while (page <= FEEDBACK_FORM_MAX_TRAVERSED_PAGES) {
    const response = await listFeedbackForms({ page, size: FEEDBACK_FORM_MAX_PAGE_SIZE });
    collected.push(...response.items);
    if (collected.length >= response.total || response.items.length === 0) break;
    page += 1;
  }

  return collected;
}

/**
 * 서버 페이지네이션을 total 까지 순회해 조건에 맞는 모든 응답 row 를 수집한다.
 * 실험 대시보드 annotation 매핑과 시트 화면은 부분 페이지만 읽으면 응답이
 * 조용히 누락되므로 이 함수를 사용한다.
 */
export async function listAllFeedbackFormRows(
  formId: string,
  params: Pick<ListFeedbackFormRowsParams, 'jobId' | 'authorUserId'> = {},
): Promise<FeedbackFormRow[]> {
  const collected: FeedbackFormRow[] = [];
  let page = 1;

  while (page <= FEEDBACK_FORM_MAX_TRAVERSED_PAGES) {
    const response = await listFeedbackFormRows(formId, {
      ...params,
      page,
      size: FEEDBACK_FORM_MAX_PAGE_SIZE,
    });
    collected.push(...response.items);
    if (collected.length >= response.total || response.items.length === 0) break;
    page += 1;
  }

  return collected;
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
      jobId: params.jobId,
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
