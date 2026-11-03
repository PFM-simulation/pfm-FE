import { apiRequest } from '@/lib/apiClient';
import { downloadBinary, encodePathSegment, withQuery } from './http';
import type { PaginatedFeedbackResponse } from './feedbackForms';

export interface FeedbackComment {
  commentId: string;
  formId: string;
  rowId: string | null;
  authorUserId: string;
  /** Server-owned display name snapshot, not an ownership identifier. */
  authorUserName: string;
  content: string;
  attachmentIds: string[];
  slideAttachmentId?: string | null;
  slidePage?: number | null;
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

export const FEEDBACK_FILE_MAX_BYTES = 50 * 1024 * 1024;
export const FEEDBACK_ATTACHMENT_LIMIT = 10;
const formPath = (formId: string) => `/api/v1/feedback-forms/${encodePathSegment(formId)}`;

/** A null row identifies the shared board discussion; row comments have a separate immutable path. */
function commentsPath(formId: string, rowId: string | null): string {
  return `${formPath(formId)}${rowId === null ? '' : `/rows/${encodePathSegment(rowId)}`}/comments`;
}

export function listFeedbackComments(formId: string, page = 1, rowId: string | null = null, size = 20) {
  return apiRequest<PaginatedFeedbackResponse<FeedbackComment>>(withQuery(commentsPath(formId, rowId), { page, size }));
}

export function createFeedbackComment(formId: string, body: { content: string; attachmentIds: string[]; slideAttachmentId?: string; slidePage?: number }, rowId: string | null = null) {
  return apiRequest<FeedbackComment>(commentsPath(formId, rowId), { method: 'POST', body: JSON.stringify(body) });
}

export function updateFeedbackComment(formId: string, commentId: string, body: { content: string; attachmentIds?: string[]; slideAttachmentId?: string; slidePage?: number }, rowId: string | null = null) {
  return apiRequest<FeedbackComment>(`${commentsPath(formId, rowId)}/${encodePathSegment(commentId)}`, { method: 'PATCH', body: JSON.stringify(body) });
}

export function deleteFeedbackComment(formId: string, commentId: string, rowId: string | null = null) {
  return apiRequest<{ formId: string; commentId: string; deleted: boolean }>(`${commentsPath(formId, rowId)}/${encodePathSegment(commentId)}`, { method: 'DELETE' });
}

/** Upload first, then link the returned UUID through a file cell or comment. */
export function uploadFeedbackAttachment(formId: string, file: File) {
  if (file.size === 0 || file.size > FEEDBACK_FILE_MAX_BYTES) throw new Error('파일은 1바이트 이상, 50MiB 이하여야 합니다.');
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

/** The server verifies file access and returns only converted PDF bytes. */
export function previewFeedbackPptxAttachment(formId: string, attachmentId: string) {
  return downloadBinary(`${formPath(formId)}/files/${encodePathSegment(attachmentId)}/preview`, 'preview.pdf');
}

export function deleteFeedbackAttachment(formId: string, attachmentId: string) {
  return apiRequest<{ attachmentId: string; formId: string; deleted: boolean }>(`${formPath(formId)}/files/${encodePathSegment(attachmentId)}`, { method: 'DELETE' });
}
