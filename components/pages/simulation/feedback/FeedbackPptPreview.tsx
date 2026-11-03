'use client';

import { useCallback, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, MessageSquare } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import { LabMeetingSlidePreview } from '@/components/pages/lab-meeting/LabMeetingSlidePreview';
import type { FeedbackForm } from '@/lib/api/feedbackForms';
import { feedbackAuthorName, type FeedbackBoardUser } from './feedbackBoardModel';
import { FeedbackEditor } from './FeedbackEditor';
import { useFeedbackPptPreview } from './useFeedbackPptPreview';

/** Page comments share the post's comment API and remain visible in its full discussion. */
export function FeedbackPptPreview({ user, form, rowId, attachmentId, initialPage, onClose }: {
  user: FeedbackBoardUser; form: FeedbackForm; rowId: string; attachmentId: string; initialPage: number; onClose: () => void;
}) {
  const [page, setPage] = useState(initialPage);
  const [pageCount, setPageCount] = useState(0);
  const [scope, setScope] = useState<'page' | 'all'>('page');
  const [writing, setWriting] = useState(false);
  const model = useFeedbackPptPreview(user, form.formId, rowId, attachmentId);
  const queryClient = useQueryClient();
  const allComments = model.comments.data ?? [];
  const visibleComments = scope === 'page'
    ? allComments.filter(comment => comment.slideAttachmentId === attachmentId && comment.slidePage === page)
    : allComments;
  const refreshComments = () => queryClient.invalidateQueries({ queryKey: ['pfm', 'feedback-board', user.userId, user.role, form.formId, 'comments', rowId] });
  const handlePageCount = useCallback((count: number) => {
    setPageCount(count);
    setPage(current => Math.min(Math.max(current, 1), count));
  }, []);

  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent className="flex h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-7xl flex-col gap-0 overflow-hidden bg-white p-0 text-slate-900 sm:h-[min(94dvh,900px)]" onInteractOutside={event => event.preventDefault()}>
      <div className="border-b px-4 py-3 pr-10">
        <DialogTitle className="text-base">PPT 미리보기</DialogTitle>
        <DialogDescription>페이지별 댓글을 남기고 전체 댓글에서 해당 페이지로 이동할 수 있습니다.</DialogDescription>
      </div>
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div className="flex min-h-[42dvh] min-w-0 flex-col bg-slate-900 lg:min-h-0 lg:flex-[3]">
          {model.loading ? <p role="status" className="flex flex-1 items-center justify-center text-sm text-white">미리보기를 불러오는 중…</p>
            : model.previewError ? <div className="m-4 text-white"><ApiErrorNotice error={model.previewError} /></div>
            : model.pdfUrl ? <LabMeetingSlidePreview pdfUrl={model.pdfUrl} page={page} onPageChange={setPage} onPageCount={handlePageCount} /> : null}
          <nav aria-label="PPT 페이지" className="flex h-12 items-center justify-center gap-3 border-t border-slate-700 text-sm text-white">
            <Button type="button" variant="ghost" size="icon" className="h-10 w-10 text-white hover:text-white" aria-label="이전 PPT 페이지" disabled={page <= 1} onClick={() => setPage(current => current - 1)}><ChevronLeft className="h-5 w-5" /></Button>
            <span aria-live="polite">{page} / {pageCount || '…'}</span>
            <Button type="button" variant="ghost" size="icon" className="h-10 w-10 text-white hover:text-white" aria-label="다음 PPT 페이지" disabled={!pageCount || page >= pageCount} onClick={() => setPage(current => current + 1)}><ChevronRight className="h-5 w-5" /></Button>
          </nav>
        </div>
        <section aria-label="PPT 댓글" className="flex min-h-0 min-w-0 flex-1 flex-col lg:max-w-sm lg:border-l">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b p-3">
            <div className="flex gap-1 text-sm"><Button type="button" size="sm" variant={scope === 'page' ? 'default' : 'ghost'} onClick={() => setScope('page')}>현재 페이지</Button><Button type="button" size="sm" variant={scope === 'all' ? 'default' : 'ghost'} onClick={() => setScope('all')}>전체 댓글 {allComments.length}</Button></div>
            <Button type="button" size="sm" variant="outline" disabled={!model.pdfUrl || !pageCount || page > pageCount} onClick={() => setWriting(true)}><MessageSquare className="mr-1 h-4 w-4" />댓글 작성</Button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">
            {model.comments.isError ? <ApiErrorNotice error={model.comments.error} /> : model.comments.isPending ? <p role="status" className="text-sm">댓글을 불러오는 중…</p> : <>
              <ul className="divide-y">{visibleComments.map(comment => <li key={comment.commentId} className="space-y-1 py-3 text-sm">
                <p className="text-xs text-slate-500">{feedbackAuthorName(comment)} · {new Date(comment.createdAt).toLocaleDateString('ko-KR')}</p>
                {comment.slideAttachmentId === attachmentId && comment.slidePage && <button type="button" className="font-medium text-blue-700 underline" onClick={() => { setPage(comment.slidePage!); setScope('page'); }}>{comment.slidePage}페이지로 이동</button>}
                <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{comment.content}</p>
              </li>)}</ul>
              {!visibleComments.length && <p className="text-sm text-slate-500">{scope === 'page' ? '이 페이지에 아직 댓글이 없습니다.' : '아직 댓글이 없습니다.'}</p>}
            </>}
          </div>
        </section>
      </div>
    </DialogContent>
    {writing && <FeedbackEditor form={form} target={{ kind: 'comment', rowId, slide: { attachmentId, page } }} onClose={() => setWriting(false)} onSaved={() => { setWriting(false); void refreshComments(); }} />}
  </Dialog>;
}
