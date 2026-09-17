'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { ArrowLeft, ChevronLeft, ChevronRight, FolderOpen, List, MessageSquare, Pencil, Plus, RefreshCw, Settings2, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import { canUseFeedbackFeature, type FeedbackForm, type FeedbackFormRow } from '@/lib/api/feedbackForms';
import { FeedbackBoardManager } from './FeedbackBoardManager';
import { FeedbackEditor } from './FeedbackEditor';
import type { FeedbackEditorTarget } from './useFeedbackEditor';
import { FeedbackAttachments } from './FeedbackAttachments';
import { boardPostTitle, orderedBoardColumns, parseFeedbackFileIds, type FeedbackBoardUser } from './feedbackBoardModel';
import { useFeedbackBoard } from './useFeedbackBoard';

function Action({ label, children, onClick, disabled }: { label: string; children: ReactNode; onClick: () => void; disabled?: boolean }) {
  return <Button type="button" variant="outline" size="sm" aria-label={label} disabled={disabled} onClick={onClick} className="h-9 shrink-0 gap-2 px-2.5 md:px-3">{children}<span className="hidden md:inline">{label}</span></Button>;
}

function Pagination({ page, total, onChange, disabled, label }: { page: number; total: number; onChange: (page: number) => void; disabled?: boolean; label: string }) {
  const last = Math.max(1, Math.ceil(total / 20));
  return <nav aria-label={`${label} 페이지`} className="flex items-center justify-center gap-3 py-3 text-xs text-slate-600">
    <Button variant="ghost" size="icon" className="h-9 w-9" disabled={disabled || page <= 1} aria-label={`${label} 이전 페이지`} onClick={() => onChange(page - 1)}><ChevronLeft className="h-4 w-4" /></Button>
    <span>{page} / {last}</span><Button variant="ghost" size="icon" className="h-9 w-9" disabled={disabled || page >= last} aria-label={`${label} 다음 페이지`} onClick={() => onChange(page + 1)}><ChevronRight className="h-4 w-4" /></Button>
  </nav>;
}

function StoredFileCell({ formId, value }: { formId: string; value?: string }) {
  try { return <FeedbackAttachments formId={formId} ids={parseFeedbackFileIds(value)} />; }
  catch { return <p role="alert" className="text-sm text-red-700">첨부 목록을 읽을 수 없습니다.</p>; }
}

function PostBody({ form, row }: { form: FeedbackForm; row: FeedbackFormRow }) {
  return <dl className="space-y-5">{orderedBoardColumns(form).map(column => <div key={column.columnId} className="min-w-0"><dt className="mb-2 text-xs font-medium text-slate-500">{column.name}</dt><dd className="min-w-0 whitespace-pre-wrap break-words text-sm leading-6">{column.dataType === 'file' ? <StoredFileCell formId={form.formId} value={row.values[column.columnId]} /> : row.values[column.columnId] || '—'}</dd></div>)}</dl>;
}

/** Research-only entry gate also covers direct routes and embedded admin surfaces. */
export function FeedbackBoardPage({ user, embedded = false }: { user: FeedbackBoardUser; embedded?: boolean }) {
  if (!canUseFeedbackFeature(user.role)) return <div className="p-6" role="alert"><h1 className="text-lg font-semibold">연구자 전용 게시판</h1><p className="mt-2 text-sm">CMSL 연구자 또는 관리자 권한이 필요합니다.</p><Link href="/simulation2" className="mt-4 inline-block text-blue-700 underline">워크스페이스로 돌아가기</Link></div>;
  return <FeedbackBoardContent key={`${user.userId}:${user.role}`} user={user} embedded={embedded} />;
}

function FeedbackBoardContent({ user, embedded }: { user: FeedbackBoardUser; embedded: boolean }) {
  const model = useFeedbackBoard(user);
  const [manager, setManager] = useState<{ form: FeedbackForm | null } | null>(null);
  const [editor, setEditor] = useState<FeedbackEditorTarget | null>(null);
  const [selectedRow, setSelectedRow] = useState<FeedbackFormRow | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const form = model.form;
  const visibleRow = model.posts.data?.items.find(row => row.rowId === selectedRow?.rowId) ?? null;
  const select = (id: string) => { model.selectBoard(id); setSelectedRow(null); setPickerOpen(false); };
  const date = (value: string) => new Date(value).toLocaleDateString('ko-KR');
  const author = (id: string) => id === user.userId ? '내 글' : `연구자 ${id.slice(0, 8)}`;
  const boardList = <div className="min-w-0">
    <div className="flex items-center justify-between border-b pb-3"><h2 className="text-sm font-semibold">게시판</h2><Action label="게시판 만들기" onClick={() => { setPickerOpen(false); setManager({ form: null }); }}><Plus className="h-4 w-4" /></Action></div>
    {model.boards.isError ? <ApiErrorNotice error={model.boards.error} /> : model.boards.isPending ? <p role="status" className="p-4 text-sm">게시판을 불러오는 중…</p> : <>
      <ul className="divide-y">{model.boards.data.items.map(board => <li key={board.formId}><button type="button" disabled={model.pending} aria-current={model.formId === board.formId ? 'page' : undefined} className={`flex w-full items-start gap-3 px-2 py-4 text-left focus-visible:outline-blue-600 ${model.formId === board.formId ? 'bg-blue-50 text-blue-800' : 'hover:bg-slate-50'}`} onClick={() => select(board.formId)}><FolderOpen className="mt-0.5 h-4 w-4 shrink-0" /><span className="min-w-0"><span className="block break-words text-sm font-medium">{board.name}</span>{board.description && <span className="mt-1 line-clamp-2 block text-xs text-slate-500">{board.description}</span>}</span></button></li>)}</ul>
      {!model.boards.data.items.length && <p className="py-6 text-sm text-slate-500">등록된 게시판이 없습니다.</p>}
      <Pagination label="게시판" page={model.boardPage} total={model.boards.data.total} onChange={model.setBoardPage} disabled={model.pending || model.boards.isFetching} />
    </>}
  </div>;
  return <div data-feedback-board className={`${embedded ? '' : 'mx-auto max-w-7xl px-3 py-5 md:px-8 md:py-8'} min-w-0 text-slate-900`}>
    <header className="mb-5 flex min-w-0 items-center gap-3 border-b pb-4">
      {!embedded && <Link href="/simulation2" aria-label="워크스페이스로 돌아가기" className="rounded-lg border p-2.5 focus-visible:ring-2"><ArrowLeft className="h-4 w-4" /></Link>}
      <div className="min-w-0 flex-1"><h1 className="text-lg font-semibold tracking-tight md:text-2xl">연구자 피드백 게시판</h1><p className="mt-1 hidden text-sm text-slate-500 md:block">실험 결과를 나누고, 연구 의견과 서비스 개선 사항을 함께 논의하세요.</p></div>
      <Action label="새로고침" disabled={model.pending} onClick={() => void model.refresh()}><RefreshCw className="h-4 w-4" /></Action>
    </header>
    {!!model.error && <ApiErrorNotice error={model.error} />}
    <div className="grid min-w-0 gap-6 md:grid-cols-[15rem_minmax(0,1fr)]">
      <aside className={`${model.formId ? 'hidden' : ''} min-w-0 md:block`}>{boardList}</aside>
      <div className="min-w-0">
        {model.formId && <div className="mb-3 md:hidden"><Action label="게시판 선택" onClick={() => setPickerOpen(true)}><List className="h-4 w-4" /><span className="max-w-52 truncate">{form?.name ?? '게시판 선택'}</span></Action></div>}
        {!model.formId ? <div className="hidden rounded-xl border border-dashed px-6 py-20 text-center text-sm text-slate-500 md:block">게시판을 선택해 연구 기록과 논의를 확인하세요.</div>
          : model.detail.isError ? <ApiErrorNotice error={model.detail.error} title="게시판을 열 수 없습니다. 접근 권한을 확인해 주세요." />
          : !form ? <p role="status">게시판을 불러오는 중…</p>
          : <>
            <section className="mb-5 border-b pb-4">
              <div className="flex min-w-0 flex-wrap items-center gap-2"><h2 className="min-w-0 flex-1 break-words text-lg font-semibold md:text-xl">{form.name}</h2>
                <Action label="게시판 설정" disabled={model.pending} onClick={() => setManager({ form })}><Settings2 className="h-4 w-4" /></Action>
                <Action label="게시판 삭제" disabled={model.pending} onClick={() => { if (window.confirm('게시판을 삭제할까요? 하위 글과 첨부파일도 더 이상 접근할 수 없습니다.')) void model.deleteBoard(); }}><Trash2 className="h-4 w-4" /></Action>
              </div>
              {form.description && <p className="mt-2 whitespace-pre-wrap break-words text-sm text-slate-600">{form.description}</p>}
            </section>
            <section aria-label="게시글" className="min-w-0">
              <div className="mb-3 flex items-center justify-between"><h3 className="text-sm font-semibold">연구 기록 <span className="text-blue-700">{model.posts.isError ? '' : model.posts.data?.total ?? ''}</span></h3><Action label="글쓰기" disabled={model.pending || !form.columns.length} onClick={() => setEditor({ kind: 'post' })}><Plus className="h-4 w-4" /></Action></div>
              {!form.columns.length && <p className="mb-3 rounded-lg bg-blue-50 p-3 text-sm text-blue-800">게시판 설정에서 사진·설명 등 필요한 입력 항목을 먼저 추가하세요.</p>}
              {model.posts.isError ? <ApiErrorNotice error={model.posts.error} /> : visibleRow ? <article className="space-y-5 rounded-xl border p-3 md:p-6">
                <div className="flex justify-between gap-2"><Action label="목록으로" onClick={() => setSelectedRow(null)}><ArrowLeft className="h-4 w-4" /></Action>{visibleRow.authorUserId === user.userId && <div className="flex gap-2"><Action label="게시글 수정" onClick={() => setEditor({ kind: 'post', row: visibleRow })}><Pencil className="h-4 w-4" /></Action><Action label="게시글 삭제" disabled={model.pending} onClick={() => { if (window.confirm('게시글을 삭제할까요?')) void model.deletePost(visibleRow.rowId, () => setSelectedRow(null)); }}><Trash2 className="h-4 w-4" /></Action></div>}</div>
                <div className="border-b pb-4"><h3 className="break-words text-lg font-semibold">{boardPostTitle(form, visibleRow)}</h3><p className="mt-2 text-xs text-slate-500">{author(visibleRow.authorUserId)} · {date(visibleRow.createdAt)}</p></div><PostBody form={form} row={visibleRow} />
              </article> : model.posts.isPending ? <p role="status" className="py-6 text-sm">게시글을 불러오는 중…</p> : <>
                <div className="hidden md:block"><table className="w-full table-fixed text-sm"><thead className="border-y bg-slate-50 text-left text-xs text-slate-500"><tr><th className="p-3">제목</th><th className="w-32 p-3">작성자</th><th className="w-28 p-3">작성일</th></tr></thead><tbody className="divide-y">{model.posts.data?.items.map(row => <tr key={row.rowId} className="hover:bg-slate-50"><td className="p-3"><button className="w-full truncate text-left font-medium text-blue-800 underline-offset-4 hover:underline focus-visible:ring-2" onClick={() => setSelectedRow(row)}>{boardPostTitle(form, row)}</button></td><td className="p-3 text-xs text-slate-500">{author(row.authorUserId)}</td><td className="p-3 text-xs text-slate-500">{date(row.createdAt)}</td></tr>)}</tbody></table></div>
                <ul className="divide-y border-y md:hidden">{model.posts.data?.items.map(row => <li key={row.rowId}><button className="w-full py-3 text-left focus-visible:ring-2" onClick={() => setSelectedRow(row)}><span className="line-clamp-2 break-words text-sm font-medium">{boardPostTitle(form, row)}</span><span className="mt-1 block text-xs text-slate-500">{author(row.authorUserId)} · {date(row.createdAt)}</span></button></li>)}</ul>
                {!model.posts.data?.items.length && <p className="py-8 text-center text-sm text-slate-500">첫 연구 기록을 남겨보세요.</p>}
                <Pagination label="게시글" page={model.postPage} total={model.posts.data?.total ?? 0} onChange={model.setPostPage} disabled={model.posts.isFetching} />
              </>}
            </section>
            <section aria-label="게시판 공용 댓글" className="mt-8 border-t pt-5">
              <div className="flex items-center justify-between gap-2"><h3 className="text-sm font-semibold">게시판 공용 댓글</h3><Action label="댓글 작성" onClick={() => setEditor({ kind: 'comment' })}><MessageSquare className="h-4 w-4" /></Action></div><p className="mt-2 text-xs text-slate-500">특정 게시글에 한정되지 않는 게시판 전체의 논의입니다.</p>
              {model.comments.isError ? <ApiErrorNotice error={model.comments.error} /> : model.comments.isPending ? <p role="status" className="py-4 text-sm">댓글을 불러오는 중…</p> : <>
                <ul className="mt-3 divide-y">{model.comments.data?.items.map(comment => <li key={comment.commentId} className="space-y-3 py-4"><div className="flex items-center justify-between gap-2"><span className="text-xs text-slate-500">{author(comment.authorUserId)} · {date(comment.createdAt)}</span>{comment.authorUserId === user.userId && <div className="flex gap-2"><Action label="댓글 수정" onClick={() => setEditor({ kind: 'comment', comment })}><Pencil className="h-4 w-4" /></Action><Action label="댓글 삭제" disabled={model.pending} onClick={() => { if (window.confirm('댓글을 삭제할까요?')) void model.deleteComment(comment.commentId); }}><Trash2 className="h-4 w-4" /></Action></div>}</div><p className="whitespace-pre-wrap break-words text-sm leading-6">{comment.content}</p><FeedbackAttachments formId={form.formId} ids={comment.attachmentIds} /></li>)}</ul>
                {!model.comments.data?.items.length && <p className="py-5 text-sm text-slate-500">아직 댓글이 없습니다.</p>}<Pagination label="댓글" page={model.commentPage} total={model.comments.data?.total ?? 0} onChange={model.setCommentPage} disabled={model.comments.isFetching} />
              </>}
            </section>
          </>}
      </div>
    </div>
    <Dialog open={pickerOpen} onOpenChange={setPickerOpen}><DialogContent className="max-h-[85dvh] w-[calc(100%-1.5rem)] overflow-y-auto"><DialogHeader><DialogTitle>게시판 선택</DialogTitle><DialogDescription>접근 가능한 연구 게시판을 선택하세요.</DialogDescription></DialogHeader>{boardList}</DialogContent></Dialog>
    {manager && <FeedbackBoardManager initial={manager.form} user={user} onSaved={id => { model.selectBoard(id); setSelectedRow(null); void model.refresh(); }} onClose={() => { setManager(null); void model.refresh(); }} />}
    {editor && form && <FeedbackEditor key={`${form.formId}:${editor.kind}`} form={form} target={editor} onClose={() => setEditor(null)} onSaved={() => { setEditor(null); setSelectedRow(null); void model.refresh(); }} />}
  </div>;
}
