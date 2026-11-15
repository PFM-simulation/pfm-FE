import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useFeedbackPptPreview } from '@/components/pages/simulation/feedback/useFeedbackPptPreview';

const api = vi.hoisted(() => ({ preview: vi.fn(), list: vi.fn(), create: vi.fn(), mentions: vi.fn() }));
vi.mock('@/lib/api/feedbackMentions', () => ({ replaceFeedbackMentions: api.mentions }));
vi.mock('@/lib/api/feedbackDiscussion', () => ({
  previewFeedbackPptxAttachment: api.preview,
  listFeedbackComments: api.list,
  createFeedbackComment: api.create,
}));
vi.mock('@/lib/authSessionEvents', () => ({ subscribeAuthSessionChanged: () => () => {} }));

const user = { userId: 'owner', role: 'kmu_cmsl' };
const makeClient = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });

beforeEach(() => {
  vi.clearAllMocks();
  api.preview.mockReturnValue(new Promise(() => {}));
  api.list.mockResolvedValue({ items: [], page: 1, size: 100, total: 0 });
  api.create.mockResolvedValue({ commentId: 'saved' });
  api.mentions.mockResolvedValue([]);
});
afterEach(cleanup);

it('retries failed tag notifications for the original PPT comment without another POST', async () => {
  const recipient = { userId: 'recipient', displayName: '연구자', loginId: 'researcher' };
  api.mentions.mockResolvedValueOnce([{ ...recipient, notificationStatus: 'failed' }])
    .mockResolvedValueOnce([{ ...recipient, notificationStatus: 'sent' }]);
  const client = makeClient();
  const { result } = renderHook(() => useFeedbackPptPreview(user, 'form', 'row', 'file'), {
    wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
  act(() => { result.current.updateCommentDraft('확인 요청'); result.current.mentions.setSelected([recipient]); });
  await act(async () => result.current.submitComment(2));
  expect(result.current.commentContentSaved).toBe(true);
  expect(result.current.commentSubmitError).toBeInstanceOf(Error);
  expect(result.current.commentDraft).toBe('확인 요청');
  await act(async () => result.current.submitComment(3));
  expect(api.create).toHaveBeenCalledOnce();
  expect(api.mentions).toHaveBeenLastCalledWith('form', { rowId: 'row', commentId: 'saved' }, ['recipient']);
  expect(result.current.commentContentSaved).toBe(false);
  expect(result.current.mentions.selected).toEqual([]);
});

it('sends the current PPT page through the existing post comment API and clears a saved draft', async () => {
  const client = makeClient();
  const invalidate = vi.spyOn(client, 'invalidateQueries');
  const { result } = renderHook(() => useFeedbackPptPreview(user, 'form', 'row', 'file'), {
    wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
  await waitFor(() => expect(result.current.comments.isSuccess).toBe(true));
  act(() => result.current.updateCommentDraft('  실험 수치 확인  '));
  await act(async () => result.current.submitComment(2));

  expect(api.create).toHaveBeenCalledWith('form', {
    content: '실험 수치 확인', attachmentIds: [], slideAttachmentId: 'file', slidePage: 2,
  }, 'row');
  expect(result.current.commentDraft).toBe('');
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ['pfm', 'feedback-board', 'owner', 'kmu_cmsl', 'form', 'comments', 'row'] });
});

it('preserves the draft after a failed send and allows a retry', async () => {
  api.create.mockRejectedValueOnce(new Error('저장 실패'));
  const client = makeClient();
  const { result } = renderHook(() => useFeedbackPptPreview(user, 'form', 'row', 'file'), {
    wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
  act(() => result.current.updateCommentDraft('다시 보낼 댓글'));
  await act(async () => result.current.submitComment(1));
  expect(result.current.commentDraft).toBe('다시 보낼 댓글');
  expect(result.current.commentSubmitError).toBeInstanceOf(Error);

  await act(async () => result.current.submitComment(1));
  expect(api.create).toHaveBeenCalledTimes(2);
  expect(result.current.commentDraft).toBe('');
  expect(result.current.commentSubmitError).toBeNull();
});

it('rejects an empty draft and invalid page before sending', async () => {
  const client = makeClient();
  const { result } = renderHook(() => useFeedbackPptPreview(user, 'form', 'row', 'file'), {
    wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
  await act(async () => result.current.submitComment(1));
  act(() => result.current.updateCommentDraft('댓글'));
  await act(async () => result.current.submitComment(0));
  expect(api.create).not.toHaveBeenCalled();
  expect(result.current.commentDraft).toBe('댓글');
});
