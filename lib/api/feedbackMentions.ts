import { apiRequest } from '@/lib/apiClient';
import { encodePathSegment, withQuery } from './http';

export interface FeedbackMentionUser {
  userId: string;
  displayName: string;
  loginId: string;
}

export interface FeedbackMention extends FeedbackMentionUser {
  notificationStatus: 'pending' | 'sending' | 'sent' | 'failed';
}

export interface FeedbackMentionTarget {
  rowId: string;
  commentId?: string;
}

const formPath = (formId: string) => `/api/v1/feedback-forms/${encodePathSegment(formId)}`;
const mentionPath = (formId: string, target: FeedbackMentionTarget) =>
  `${formPath(formId)}/rows/${encodePathSegment(target.rowId)}${target.commentId ? `/comments/${encodePathSegment(target.commentId)}` : ''}/mentions`;

/** Candidate responses deliberately contain no email addresses. */
export function searchFeedbackMentionUsers(formId: string, query: string, signal?: AbortSignal): Promise<FeedbackMentionUser[]> {
  return apiRequest(withQuery(`${formPath(formId)}/mention-users`, { q: query }), { signal });
}

export function listFeedbackMentions(formId: string, target: FeedbackMentionTarget): Promise<FeedbackMention[]> {
  return apiRequest(mentionPath(formId, target));
}

/** PUT preserves delivered notifications; retries only undelivered recipients. */
export function replaceFeedbackMentions(formId: string, target: FeedbackMentionTarget, userIds: string[]): Promise<FeedbackMention[]> {
  return apiRequest(mentionPath(formId, target), {
    method: 'PUT', body: JSON.stringify({ userIds }), timeoutMs: 120_000,
  });
}
