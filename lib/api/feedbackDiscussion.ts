import { apiRequest } from '@/lib/apiClient';
import { downloadBinary, encodePathSegment, withQuery } from './http';
import type { PaginatedFeedbackResponse } from './feedbackForms';

export interface FeedbackComment {
  commentId: string;
  formId: string;
  authorUserId: string;
  content: string;
  attachmentIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface FeedbackAttachment {
  attachmentId: string;
  formId: string;
  uploaderUserId: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  createdAt: string;
  contentPath: string;
}

export const FEEDBACK_FILE_MAX_BYTES = 10 * 1024 * 1024;
export const FEEDBACK_ATTACHMENT_LIMIT = 10;
const formPath = (formId: string) => `/api/v1/feedback-forms/${encodePathSegment(formId)}`;

/** Comments belong to the entire board, never to an individual row. */
export function listFeedbackComments(formId: string, page = 1) {
  return apiRequest<PaginatedFeedbackResponse<FeedbackComment>>(withQuery(`${formPath(formId)}/comments`, { page, size: 20 }));
}

export function createFeedbackComment(formId: string, body: { content: string; attachmentIds: string[] }) {
  return apiRequest<FeedbackComment>(`${formPath(formId)}/comments`, { method: 'POST', body: JSON.stringify(body) });
}

export function updateFeedbackComment(formId: string, commentId: string, body: { content: string; attachmentIds?: string[] }) {
  return apiRequest<FeedbackComment>(`${formPath(formId)}/comments/${encodePathSegment(commentId)}`, { method: 'PATCH', body: JSON.stringify(body) });
}

export function deleteFeedbackComment(formId: string, commentId: string) {
  return apiRequest<{ formId: string; commentId: string; deleted: boolean }>(`${formPath(formId)}/comments/${encodePathSegment(commentId)}`, { method: 'DELETE' });
}

/** Upload first, then link the returned UUID through a file cell or comment. */
export function uploadFeedbackAttachment(formId: string, file: File) {
  if (file.size === 0 || file.size > FEEDBACK_FILE_MAX_BYTES) throw new Error('파일은 1바이트 이상, 10MiB 이하여야 합니다.');
  const body = new FormData();
  body.append('file', file);
  return apiRequest<FeedbackAttachment>(`${formPath(formId)}/files`, { method: 'POST', body });
}

export function getFeedbackAttachment(formId: string, attachmentId: string) {
  return apiRequest<FeedbackAttachment>(`${formPath(formId)}/files/${encodePathSegment(attachmentId)}`);
}

export function downloadFeedbackAttachment(formId: string, attachmentId: string, filename: string) {
  // Build an authenticated same-API path; never follow arbitrary metadata URLs.
  return downloadBinary(`${formPath(formId)}/files/${encodePathSegment(attachmentId)}/content`, filename);
}

export function deleteFeedbackAttachment(formId: string, attachmentId: string) {
  return apiRequest<{ attachmentId: string; formId: string; deleted: boolean }>(`${formPath(formId)}/files/${encodePathSegment(attachmentId)}`, { method: 'DELETE' });
}
