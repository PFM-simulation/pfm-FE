import { cleanup, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, expect, it, vi } from 'vitest';
import { FeedbackPptPreview } from '@/components/pages/simulation/feedback/FeedbackPptPreview';
import type { FeedbackForm } from '@/lib/api/feedbackForms';

vi.mock('@/components/pages/simulation/feedback/useFeedbackPptPreview', () => ({
  useFeedbackPptPreview: () => ({
    pdfUrl: 'blob:ppt-preview', previewError: null, loading: false,
    comments: { data: [{ commentId: 'comment', formId: 'form', rowId: 'row', authorUserId: 'owner', authorUserName: '작성자', content: '페이지 의견', attachmentIds: [], slideAttachmentId: 'file', slidePage: 1, createdAt: '2026-11-03T00:00:00Z', updatedAt: '2026-11-03T00:00:00Z' }], isError: false, isPending: false },
  }),
}));
vi.mock('@/components/pages/lab-meeting/LabMeetingSlidePreview', () => ({
  LabMeetingSlidePreview: ({ showPageShadow }: { showPageShadow: boolean }) => <div data-testid="slide-preview" data-shadow={showPageShadow} />,
}));

afterEach(cleanup);

it('keeps the post content above scrolling comments and places the window controls in the top bar without a backdrop', () => {
  const form: FeedbackForm = { formId: 'form', folderId: 'folder', name: '게시판', description: null, allowedRoles: ['KMU_CMSL'], createdBy: 'owner', updatedBy: 'owner', columns: [], createdAt: '', updatedAt: '' };
  render(<QueryClientProvider client={new QueryClient()}><FeedbackPptPreview user={{ userId: 'owner', role: 'kmu_cmsl' }} form={form} rowId="row" attachmentId="file" initialPage={1} postContent="실험 내용" onClose={vi.fn()} /></QueryClientProvider>);

  const dialog = screen.getByRole('dialog', { name: 'PPT 미리보기' });
  const content = within(dialog).getByLabelText('게시글 내용');
  const comments = within(dialog).getByRole('region', { name: 'PPT 댓글' });
  expect(content.textContent).toBe('실험 내용');
  const commentText = within(comments).getByText('페이지 의견');
  expect(content.compareDocumentPosition(commentText) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  const topBar = dialog.querySelector('header[aria-label="PPT 미리보기 창 조작"]');
  expect(topBar?.contains(within(dialog).getByRole('button', { name: 'PPT 미리보기 창 이동' }))).toBe(true);
  expect(topBar?.contains(within(dialog).getByRole('button', { name: 'PPT 미리보기 창 크기 조절' }))).toBe(true);
  expect(topBar?.compareDocumentPosition(comments) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(topBar?.querySelector('.ui-dialog-title')).toBeNull();
  expect(dialog.getAttribute('style')).toContain('box-shadow: none');
  expect(screen.queryByTestId('slide-preview')?.getAttribute('data-shadow')).toBe('false');
  expect(document.querySelector('[data-state="open"].bg-black\\/80')).toBeNull();
});
