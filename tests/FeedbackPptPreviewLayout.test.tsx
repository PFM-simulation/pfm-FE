import { useEffect, useState } from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, expect, it, vi } from 'vitest';
import { FeedbackPptPreview } from '@/components/pages/simulation/feedback/FeedbackPptPreview';

const actions = vi.hoisted(() => ({ submit: vi.fn() }));

vi.mock('@/components/pages/simulation/feedback/useFeedbackPptPreview', () => ({
  useFeedbackPptPreview: () => {
    const [commentDraft, updateCommentDraft] = useState('');
    return {
    pdfUrl: 'blob:ppt-preview', previewError: null, loading: false,
    comments: { data: [1, 2].map(slidePage => ({ commentId: `comment-${slidePage}`, formId: 'form', rowId: 'row', authorUserId: 'owner', authorUserName: '작성자', content: `${slidePage}페이지 의견`, attachmentIds: [], slideAttachmentId: 'file', slidePage, createdAt: '2026-11-03T00:00:00Z', updatedAt: '2026-11-03T00:00:00Z' })), isError: false, isPending: false },
    commentDraft, updateCommentDraft, submittingComment: false, commentSubmitError: null, submitComment: actions.submit,
    mentions: { selected: [], setSelected: vi.fn() }, commentContentSaved: false,
    };
  },
}));
vi.mock('@/components/pages/lab-meeting/LabMeetingSlidePreview', () => ({
  LabMeetingSlidePreview: ({ showPageShadow, onPageCount }: { showPageShadow: boolean; onPageCount: (count: number) => void }) => {
    useEffect(() => onPageCount(3), [onPageCount]);
    return <div data-testid="slide-preview" data-shadow={showPageShadow} />;
  },
}));

afterEach(() => { cleanup(); actions.submit.mockClear(); });

it('keeps the post title above content and shows an inline page comment composer below the list', () => {
  render(<QueryClientProvider client={new QueryClient()}><FeedbackPptPreview user={{ userId: 'owner', role: 'kmu_cmsl' }} formId="form" rowId="row" attachmentId="file" initialPage={1} postTitle="실험 제목" postContent="실험 내용" onClose={vi.fn()} /></QueryClientProvider>);

  const dialog = screen.getByRole('dialog', { name: 'PPT 미리보기' });
  const content = within(dialog).getByLabelText('게시글 내용');
  const comments = within(dialog).getByRole('region', { name: 'PPT 댓글' });
  expect(content.textContent).toContain('실험 제목');
  expect(content.textContent).toContain('실험 내용');
  expect(content.querySelector('h2')?.textContent).toBe('실험 제목');
  const commentText = within(comments).getByText('1페이지 의견');
  expect(content.compareDocumentPosition(commentText) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  const topBar = dialog.querySelector('header[aria-label="PPT 미리보기 창 조작"]');
  expect(topBar?.contains(within(dialog).getByRole('button', { name: 'PPT 미리보기 창 이동' }))).toBe(true);
  expect(topBar?.contains(within(dialog).getByRole('button', { name: 'PPT 미리보기 창 크기 조절' }))).toBe(true);
  expect(topBar?.compareDocumentPosition(comments) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(topBar?.querySelector('.ui-dialog-title')).toBeNull();
  expect(dialog.getAttribute('style')).toContain('box-shadow: none');
  expect(screen.queryByTestId('slide-preview')?.getAttribute('data-shadow')).toBe('false');
  expect(document.querySelector('[data-state="open"].bg-black\\/80')).toBeNull();
  expect(within(dialog).queryByRole('button', { name: '댓글 작성' })).toBeNull();
  expect(within(dialog).queryByRole('button', { name: '1페이지로 이동' })).toBeNull();
  const input = within(dialog).getByRole('textbox', { name: '현재 PPT 페이지 댓글 입력' });
  const send = within(dialog).getByRole('button', { name: '전송' });
  expect(input.className).toContain('col-span-4');
  expect(send.className).toContain('col-span-1');
  fireEvent.change(input, { target: { value: '새 의견' } });
  fireEvent.click(send);
  expect(actions.submit).toHaveBeenCalledWith(1);
  fireEvent.click(within(dialog).getByRole('button', { name: '전체 댓글 2' }));
  expect(within(dialog).queryByRole('button', { name: '1페이지로 이동' })).toBeNull();
  fireEvent.click(within(dialog).getByRole('button', { name: '2페이지로 이동' }));
  expect(within(dialog).queryByRole('button', { name: '2페이지로 이동' })).toBeNull();
});
