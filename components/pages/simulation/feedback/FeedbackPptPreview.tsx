'use client';

import { useCallback, useState } from 'react';
import { ChevronLeft, ChevronRight, Move, MoveDiagonal2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import { LabMeetingSlidePreview } from '@/components/pages/lab-meeting/LabMeetingSlidePreview';
import { feedbackAuthorName, type FeedbackBoardUser } from './feedbackBoardModel';
import { useFeedbackDialogPosition } from './useFeedbackDialogPosition';
import { useFeedbackPptPreview } from './useFeedbackPptPreview';
import { FeedbackMentionPicker } from './FeedbackMentionPicker';
import { FeedbackMentionTags } from './FeedbackMentionTags';

const previewLayout = {
  defaultWidth: 'min(80rem, calc(100vw - 24px))',
  defaultHeight: 'min(900px, calc(var(--ui-viewport-height, 100dvh) - 24px))',
  defaultMaxHeight: 'calc(var(--ui-viewport-height, 100dvh) - 24px)',
  minHeight: 320,
};

/** Page comments share the post's comment API and remain visible in its full discussion. */
export function FeedbackPptPreview({ user, formId, rowId, attachmentId, initialPage, postTitle, postContent, onClose }: {
  user: FeedbackBoardUser; formId: string; rowId: string; attachmentId: string; initialPage: number; postTitle: string; postContent: string; onClose: () => void;
}) {
  const [page, setPage] = useState(initialPage);
  const [pageCount, setPageCount] = useState(0);
  const [scope, setScope] = useState<'page' | 'all'>('page');
  const model = useFeedbackPptPreview(user, formId, rowId, attachmentId);
  const drag = useFeedbackDialogPosition(true, previewLayout);
  const allComments = model.comments.data ?? [];
  const visibleComments = scope === 'page'
    ? allComments.filter(comment => comment.slideAttachmentId === attachmentId && comment.slidePage === page)
    : allComments;
  const handlePageCount = useCallback((count: number) => {
    setPageCount(count);
    setPage(current => Math.min(Math.max(current, 1), count));
  }, []);

  return <Dialog open onOpenChange={open => { if (!open && !model.submittingComment) onClose(); }}>
    <DialogContent
      ref={drag.contentRef}
      showOverlay={false}
      className="flex max-w-none flex-col gap-0 overflow-hidden rounded-lg bg-white p-0 text-slate-900 shadow-none [&_.ui-dialog-close]:z-10 [&_.ui-dialog-close]:bg-white [&_.ui-dialog-close]:p-2"
      style={{ ...drag.positionStyle, ...drag.sizeStyle, padding: 0, gap: 0, overflow: 'hidden', boxShadow: 'none', animation: 'none', transition: 'none' }}
      onInteractOutside={event => event.preventDefault()}
      onEscapeKeyDown={event => { if (model.submittingComment) event.preventDefault(); }}
    >
      <DialogTitle className="sr-only">PPT 미리보기</DialogTitle>
      <DialogDescription className="sr-only">게시글 내용을 보면서 페이지별 댓글을 남길 수 있습니다. 상단 이동 버튼으로 창을 옮기고 크기 조절 버튼으로 크기를 바꿀 수 있습니다.</DialogDescription>
      <header aria-label="PPT 미리보기 창 조작" className="flex h-11 shrink-0 items-center border-b bg-slate-50 pr-10">
        <button type="button" aria-label="PPT 미리보기 창 이동" aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown Home" title="드래그 또는 방향키로 이동 · Home으로 중앙 배치" className={`flex h-11 min-w-0 flex-1 touch-none select-none items-center gap-2 px-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 ${drag.isDragging ? 'cursor-grabbing' : 'cursor-grab'}`} {...drag.moveHandleProps}><Move className="h-4 w-4" aria-hidden="true" />이동</button>
        <button type="button" aria-label="PPT 미리보기 창 크기 조절" aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown Home" title="드래그 또는 방향키로 크기 조절 · Home으로 기본 크기 복원" data-resizing={drag.isResizing} className="flex h-11 w-11 shrink-0 cursor-nwse-resize touch-none select-none items-center justify-center hover:bg-slate-200 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2" {...drag.resizeHandleProps}><MoveDiagonal2 className="h-4 w-4" aria-hidden="true" /></button>
      </header>
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div className="flex min-h-0 min-w-0 basis-1/2 flex-col bg-slate-900 lg:basis-0 lg:flex-[3]">
          {model.loading ? <p role="status" className="flex flex-1 items-center justify-center text-sm text-white">미리보기를 불러오는 중…</p>
            : model.previewError ? <div className="m-4 text-white"><ApiErrorNotice error={model.previewError} /></div>
            : model.pdfUrl ? <LabMeetingSlidePreview pdfUrl={model.pdfUrl} page={page} onPageChange={setPage} onPageCount={handlePageCount} showPageShadow={false} /> : null}
          <nav aria-label="PPT 페이지" className="flex h-12 items-center justify-center gap-3 border-t border-slate-700 text-sm text-white">
            <Button type="button" variant="ghost" size="icon" className="h-10 w-10 text-white hover:text-white" aria-label="이전 PPT 페이지" disabled={page <= 1} onClick={() => setPage(current => current - 1)}><ChevronLeft className="h-5 w-5" /></Button>
            <span aria-live="polite">{page} / {pageCount || '…'}</span>
            <Button type="button" variant="ghost" size="icon" className="h-10 w-10 text-white hover:text-white" aria-label="다음 PPT 페이지" disabled={!pageCount || page >= pageCount} onClick={() => setPage(current => current + 1)}><ChevronRight className="h-5 w-5" /></Button>
          </nav>
        </div>
        <section aria-label="PPT 댓글" className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto lg:max-w-sm lg:border-l">
          <section className="max-h-24 shrink-0 overflow-y-auto border-b p-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 lg:max-h-40" aria-label="게시글 내용" tabIndex={0}>
            <h2 className="mb-1 font-semibold [overflow-wrap:anywhere]">{postTitle}</h2>
            <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{postContent || '내용 없음'}</p>
          </section>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b p-3">
            <div className="flex gap-1 text-sm"><Button type="button" size="sm" variant={scope === 'page' ? 'default' : 'ghost'} onClick={() => setScope('page')}>현재 페이지</Button><Button type="button" size="sm" variant={scope === 'all' ? 'default' : 'ghost'} onClick={() => setScope('all')}>전체 댓글 {allComments.length}</Button></div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">
            {model.comments.isError ? <ApiErrorNotice error={model.comments.error} /> : model.comments.isPending ? <p role="status" className="text-sm">댓글을 불러오는 중…</p> : <>
              <ul className="divide-y">{visibleComments.map(comment => <li key={comment.commentId} className="space-y-1 py-3 text-sm">
                <p className="text-xs text-slate-500">{feedbackAuthorName(comment)} · {new Date(comment.createdAt).toLocaleDateString('ko-KR')}</p>
                {comment.slideAttachmentId === attachmentId && comment.slidePage && comment.slidePage !== page && <button type="button" className="font-medium text-blue-700 underline" onClick={() => { setPage(comment.slidePage!); setScope('page'); }}>{comment.slidePage}페이지로 이동</button>}
                <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{comment.content}</p>
                <FeedbackMentionTags formId={formId} rowId={rowId} commentId={comment.commentId} revision={`${comment.updatedAt}:${model.comments.dataUpdatedAt}`} />
              </li>)}</ul>
              {!visibleComments.length && <p className="text-sm text-slate-500">{scope === 'page' ? '이 페이지에 아직 댓글이 없습니다.' : '아직 댓글이 없습니다.'}</p>}
            </>}
          </div>
          <form className="shrink-0 border-t p-3" onSubmit={event => { event.preventDefault(); void model.submitComment(page); }}>
            {model.commentSubmitError && <ApiErrorNotice error={model.commentSubmitError} compact />}
            <details className="mb-2 max-h-48 overflow-y-auto">
              <summary className="min-h-11 cursor-pointer py-3 text-sm">유저 태그{model.mentions.selected.length ? ` (${model.mentions.selected.length})` : ''}</summary>
              <FeedbackMentionPicker formId={formId} selected={model.mentions.selected} onChange={model.mentions.setSelected} disabled={model.submittingComment} />
            </details>
            {model.commentContentSaved && <p role="status" className="mb-2 text-xs">댓글은 저장되었습니다. 태그·알림을 재시도해 주세요.</p>}
            <div className="grid grid-cols-5 items-stretch gap-2">
              <textarea aria-label="현재 PPT 페이지 댓글 입력" placeholder={`${page}페이지에 댓글을 남겨주세요`} rows={2} maxLength={5000} value={model.commentDraft} onChange={event => model.updateCommentDraft(event.target.value)} disabled={model.submittingComment || model.commentContentSaved} className="col-span-4 min-h-11 min-w-0 resize-none rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600 disabled:opacity-60" />
              <Button type="submit" className="col-span-1 h-full min-h-11 min-w-0 px-1 text-sm" disabled={!model.pdfUrl || !pageCount || page > pageCount || !model.commentDraft.trim() || model.submittingComment} aria-busy={model.submittingComment}>{model.commentContentSaved ? '재시도' : '전송'}</Button>
            </div>
          </form>
        </section>
      </div>
    </DialogContent>
  </Dialog>;
}
