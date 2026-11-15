'use client';

import { useState } from 'react';
import { ChevronLeft, ChevronRight, MessageSquare, Pencil, RefreshCw, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import type { FeedbackForm } from '@/lib/api/feedbackForms';
import type { FeedbackComment } from '@/lib/api/feedbackDiscussion';
import { feedbackAuthorName, type FeedbackBoardUser } from './feedbackBoardModel';
import { FeedbackAttachments } from './FeedbackAttachments';
import { FeedbackMentionTags } from './FeedbackMentionTags';
import { FeedbackEditor } from './FeedbackEditor';
import { useFeedbackComments } from './useFeedbackComments';

export function FeedbackComments({ user, form, rowId, onOpenSlide }: { user: FeedbackBoardUser; form: FeedbackForm; rowId: string; onOpenSlide?: (attachmentId: string, page: number) => void }) {
  // Remount local page/draft state on a scope change; cached responses still have separate keys.
  return <CommentScope key={JSON.stringify([user.userId, user.role, form.formId, rowId])} user={user} form={form} rowId={rowId} onOpenSlide={onOpenSlide} />;
}

function CommentScope({ user, form, rowId, onOpenSlide }: { user: FeedbackBoardUser; form: FeedbackForm; rowId: string; onOpenSlide?: (attachmentId: string, page: number) => void }) {
  const model = useFeedbackComments(user, form.formId, rowId);
  const [editor, setEditor] = useState<{ comment?: FeedbackComment } | null>(null);
  const title = '게시글 댓글';
  const lastPage = Math.max(1, Math.ceil((model.query.data?.total ?? 0) / 20));
  return <section aria-label={title} className="mt-8 min-w-0 border-t pt-5">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-base font-semibold">{title} {!model.query.isError && model.query.data && <span className="text-blue-700">{model.query.data.total}</span>}</h3>
      <div className="flex shrink-0 gap-2"><Button type="button" variant="ghost" size="icon" aria-label={`${title} 새로고침`} className="h-9 w-9" disabled={model.pending || model.query.isFetching} onClick={() => void model.refresh()}><RefreshCw className="h-4 w-4" /></Button>
        <Button type="button" variant="outline" size="sm" aria-label="댓글 작성" className="h-9 gap-2 px-2.5" disabled={model.query.isError || model.pending} onClick={() => setEditor({})}><MessageSquare className="h-4 w-4" /><span className="hidden md:inline">댓글 작성</span></Button>
      </div>
    </div>
    <p className="mt-2 text-xs text-slate-500">이 게시글에 대한 의견과 첨부자료를 남겨주세요.</p>
    {!!model.error && <ApiErrorNotice error={model.error} compact />}
    {model.query.isError ? <ApiErrorNotice error={model.query.error} /> : model.query.isPending ? <p role="status" className="py-4 text-sm">댓글을 불러오는 중…</p> : <>
      <ul className="mt-3 divide-y">{model.query.data.items.map(comment => <li key={comment.commentId} className="min-w-0 space-y-3 py-4">
        <div className="flex items-center justify-between gap-2"><span className="min-w-0 text-xs text-slate-500 [overflow-wrap:anywhere]">{feedbackAuthorName(comment)} · {new Date(comment.createdAt).toLocaleDateString('ko-KR')}</span>
          {comment.authorUserId === user.userId && <div className="flex shrink-0 gap-2">
            <Button type="button" variant="outline" size="icon" className="h-9 w-9" aria-label="댓글 수정" disabled={model.pending} onClick={() => setEditor({ comment })}><Pencil className="h-4 w-4" /></Button>
            <Button type="button" variant="outline" size="icon" className="h-9 w-9" aria-label="댓글 삭제" disabled={model.pending} onClick={() => { if (window.confirm('댓글을 삭제할까요?')) void model.remove(comment); }}><Trash2 className="h-4 w-4" /></Button>
          </div>}
        </div>
        {comment.slideAttachmentId && comment.slidePage && onOpenSlide && <button type="button" className="text-sm font-medium text-blue-700 underline" onClick={() => onOpenSlide(comment.slideAttachmentId!, comment.slidePage!)}>PPT {comment.slidePage}페이지로 이동</button>}
        <p className="whitespace-pre-wrap text-sm leading-6 [overflow-wrap:anywhere]">{comment.content}</p><FeedbackAttachments formId={form.formId} ids={comment.attachmentIds} />
        <FeedbackMentionTags formId={form.formId} rowId={rowId} commentId={comment.commentId} revision={`${comment.updatedAt}:${model.query.dataUpdatedAt}`} />
      </li>)}</ul>
      {!model.query.data.items.length && <p className="py-5 text-sm text-slate-500">아직 댓글이 없습니다.</p>}
      <nav aria-label={`${title} 페이지`} className="flex items-center justify-center gap-3 py-3 text-xs text-slate-600">
        <Button variant="ghost" size="icon" className="h-9 w-9" aria-label="댓글 이전 페이지" disabled={model.pending || model.query.isFetching || model.page <= 1} onClick={() => model.setPage(model.page - 1)}><ChevronLeft className="h-4 w-4" /></Button>
        <span>{model.page} / {lastPage}</span><Button variant="ghost" size="icon" className="h-9 w-9" aria-label="댓글 다음 페이지" disabled={model.pending || model.query.isFetching || model.page >= lastPage} onClick={() => model.setPage(model.page + 1)}><ChevronRight className="h-4 w-4" /></Button>
      </nav>
    </>}
    {editor && <FeedbackEditor form={form} target={{ kind: 'comment', rowId, comment: editor.comment }} onClose={() => setEditor(null)} onSaved={() => { setEditor(null); void model.refresh(); }} />}
  </section>;
}
