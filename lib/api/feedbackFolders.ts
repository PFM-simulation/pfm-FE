import { apiRequest } from '../apiClient';
import { encodePathSegment, withQuery } from './http';
import type { CreateFeedbackFormBody, FeedbackForm, PaginatedFeedbackResponse } from './feedbackForms';

/** Folder metadata is separate from the forms and posts it contains. */
export interface FeedbackFolder {
  folderId: string;
  name: string;
  createdBy: string;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface FeedbackFolderPageParams {
  page?: number;
  size?: number;
}

export interface DeleteFeedbackFolderResponse {
  folderId: string;
  deleted: boolean;
}

const folderPath = (folderId: string) => `/api/v1/feedback-folders/${encodePathSegment(folderId)}`;

export function listFeedbackFolders(params: FeedbackFolderPageParams = {}): Promise<PaginatedFeedbackResponse<FeedbackFolder>> {
  return apiRequest(withQuery('/api/v1/feedback-folders', params));
}

export function createFeedbackFolder(name: string): Promise<FeedbackFolder> {
  return apiRequest('/api/v1/feedback-folders', { method: 'POST', body: JSON.stringify({ name }) });
}

export function getFeedbackFolder(folderId: string): Promise<FeedbackFolder> {
  return apiRequest(folderPath(folderId));
}

export function updateFeedbackFolder(folderId: string, name: string): Promise<FeedbackFolder> {
  return apiRequest(folderPath(folderId), { method: 'PATCH', body: JSON.stringify({ name }) });
}

export function deleteFeedbackFolder(folderId: string): Promise<DeleteFeedbackFolderResponse> {
  return apiRequest(folderPath(folderId), { method: 'DELETE' });
}

export function listFeedbackFolderForms(folderId: string, params: FeedbackFolderPageParams = {}): Promise<PaginatedFeedbackResponse<FeedbackForm>> {
  return apiRequest(withQuery(`${folderPath(folderId)}/forms`, params));
}

export function createFeedbackFolderForm(folderId: string, body: CreateFeedbackFormBody): Promise<FeedbackForm> {
  return apiRequest(`${folderPath(folderId)}/forms`, { method: 'POST', body: JSON.stringify(body) });
}
