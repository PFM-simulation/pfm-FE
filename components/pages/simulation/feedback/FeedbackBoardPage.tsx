'use client';

import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { AlertTriangle, ArrowLeft, CheckCircle2, ChevronLeft, ChevronRight, CircleDot, FlaskConical, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import { canUseFeedbackFeature, type FeedbackBoardKind, type FeedbackForm, type FeedbackFormColumn, type FeedbackFormRow, type FeedbackIssueStatus } from '@/lib/api/feedbackForms';
import { FeedbackComments } from './FeedbackComments';
import { FeedbackEditor } from './FeedbackEditor';
import type { FeedbackEditorTarget } from './useFeedbackEditor';
import { FeedbackAttachments } from './FeedbackAttachments';
import { FeedbackMentionTags } from './FeedbackMentionTags';
import { FeedbackPptPreview } from './FeedbackPptPreview';
import { boardPostFields, boardPostNoun, newPostLabel, boardPostTitle, feedbackAuthorName, orderedBoardColumns, parseFeedbackFileIds, type FeedbackBoardUser } from './feedbackBoardModel';
import { useFeedbackBoard } from './useFeedbackBoard';
import { useFeedbackIssueNavigation } from './useFeedbackIssueNavigation';
import { ExperimentFolderPanel } from './ExperimentFolderPanel';
import { ExperimentPostTabs } from './ExperimentPostTabs';
import { groupExperimentColumns, isExperimentBoard } from './experimentBoardTabs';

function Action({ label, children, onClick, disabled, iconOnly = false }: { label: string; children: ReactNode; onClick: () => void; disabled?: boolean; iconOnly?: boolean }) {
  return <Button type="button" variant="outline" size="sm" aria-label={label} disabled={disabled} onClick={onClick} className="h-11 shrink-0 gap-2 px-3">{children}{!iconOnly && <span className="hidden sm:inline">{label}</span>}</Button>;
}

function IssueStatusAction({ status, onClick, disabled }: { status: FeedbackIssueStatus; onClick: () => void; disabled: boolean }) {
  return <Button type="button" variant="outline" size="sm" className="ml-auto min-h-10 shrink-0 gap-2" disabled={disabled} onClick={onClick}>
    {status === 'closed' ? <CircleDot className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
    {status === 'closed' ? '이슈 다시 열기' : '이슈 해결'}
  </Button>;
}

function Pagination({ noun, page, total, onChange, disabled }: { noun: string; page: number; total: number; onChange: (page: number) => void; disabled?: boolean }) {
  const last = Math.max(1, Math.ceil(total / 20));
  return <nav aria-label={`${noun} 페이지`} className="flex items-center justify-center gap-3 border-t py-3 text-xs text-slate-600">
    <Button variant="ghost" size="icon" className="h-11 w-11" disabled={disabled || page <= 1} aria-label={`${noun} 이전 페이지`} onClick={() => onChange(page - 1)}><ChevronLeft className="h-4 w-4" /></Button>
    <span>{page} / {last}</span><Button variant="ghost" size="icon" className="h-11 w-11" disabled={disabled || page >= last} aria-label={`${noun} 다음 페이지`} onClick={() => onChange(page + 1)}><ChevronRight className="h-4 w-4" /></Button>
  </nav>;
}

function StoredFileCell({ formId, value, onPreviewPptx }: { formId: string; value?: string; onPreviewPptx: (id: string) => void }) {
  try { return <FeedbackAttachments formId={formId} ids={parseFeedbackFileIds(value)} onPreviewPptx={onPreviewPptx} />; }
  catch { return <p role="alert" className="text-sm text-red-700">첨부 목록을 읽을 수 없습니다.</p>; }
}

function PostBody({ form, row, onPreviewPptx }: { form: FeedbackForm; row: FeedbackFormRow; onPreviewPptx: (id: string) => void }) {
  const { title, content } = boardPostFields(form);
  const experiment = isExperimentBoard(form);
  // 실험 게시판은 표준 항목을 탭으로 보이고, 표준 이름이 아닌 항목만 아래에 기존 펼침 목록으로 남긴다.
  const listedColumns: FeedbackFormColumn[] = experiment
    ? groupExperimentColumns(form).others
    : orderedBoardColumns(form).filter(column => column.columnId !== title?.columnId && column.columnId !== content?.columnId);
  return <div className="space-y-3 md:space-y-4">
    {content && <section aria-label="게시글 내용" className="min-w-0"><h4 className="mb-2 text-base font-semibold md:text-lg">내용</h4><div className="whitespace-pre-wrap text-sm leading-6 [overflow-wrap:anywhere]">{row.values[content.columnId] || '내용 없음'}</div></section>}
    {experiment && <ExperimentPostTabs form={form} row={row} renderFiles={(_column, value) => value?.trim() && value.trim() !== '[]' ? <StoredFileCell formId={form.formId} value={value} onPreviewPptx={onPreviewPptx} /> : <p className="text-slate-500">등록된 파일이 없습니다.</p>} />}
    {listedColumns.map(column => (
      <details key={column.columnId} data-post-column={column.columnId} className="group min-w-0 overflow-hidden rounded-lg border border-slate-200">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 bg-slate-50 px-3 py-3 text-slate-900 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 md:gap-3 md:px-4 [&::-webkit-details-marker]:hidden">
          <ChevronRight className="h-4 w-4 shrink-0 text-blue-700 transition-transform group-open:rotate-90 motion-reduce:transition-none md:h-5 md:w-5" aria-hidden="true" />
          <h4 className="min-w-0 text-base font-semibold leading-6 [overflow-wrap:anywhere] md:text-lg md:leading-7">{column.name}</h4>
        </summary>
        <div className="min-w-0 border-t border-slate-200 px-3 py-3 text-sm leading-6 md:px-4 md:py-4">
          {column.dataType === 'file' ? <StoredFileCell formId={form.formId} value={row.values[column.columnId]} onPreviewPptx={onPreviewPptx} /> : <div className="whitespace-pre-wrap [overflow-wrap:anywhere]">{row.values[column.columnId] || '—'}</div>}
        </div>
      </details>
    ))}
  </div>;
}

/** 피드백의 연구자 제한과 실험의 인증 사용자 공동 진입을 구분한다. */
export function FeedbackBoardPage({ user, embedded = false, navigationMode = 'history', boardKind = 'feedback' }: { user: FeedbackBoardUser; embedded?: boolean; navigationMode?: 'history' | 'local'; boardKind?: FeedbackBoardKind }) {
  if (boardKind === 'feedback' && !canUseFeedbackFeature(user.role)) return <div className="p-6" role="alert"><h1 className="text-lg font-semibold">연구자 전용 게시판</h1><p className="mt-2 text-sm">CMSL 연구자 또는 관리자 권한이 필요합니다.</p><Link href="/simulation2" className="mt-4 inline-block text-blue-700 underline">워크스페이스로 돌아가기</Link></div>;
  return <FeedbackBoardContent key={`${user.userId}:${user.role}:${boardKind}`} user={user} embedded={embedded} navigationMode={navigationMode} boardKind={boardKind} />;
}

function FeedbackBoardContent({ user, embedded, navigationMode, boardKind }: { user: FeedbackBoardUser; embedded: boolean; navigationMode: 'history' | 'local'; boardKind: FeedbackBoardKind }) {
  const experiment = boardKind === 'experiment';
  const noun = boardPostNoun(boardKind);
  const objectLabel = experiment ? '실험을' : '이슈를';
  const [issueTab, setIssueTab] = useState<'open' | 'closed'>('open');
  const { selectedIssueId, openIssue, closeIssue, folderId, openFolder } = useFeedbackIssueNavigation(navigationMode);
  const model = useFeedbackBoard(user, issueTab, boardKind, folderId);
  const [editor, setEditor] = useState<{ form: FeedbackForm; target: FeedbackEditorTarget } | null>(null);
  const [pptPreview, setPptPreview] = useState<{ formId: string; rowId: string; attachmentId: string; page: number } | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const listOffset = useRef(0);
  const selectPost = (id: string) => {
    listOffset.current = boardRef.current?.closest<HTMLElement>('[data-feedback-scroll]')?.scrollTop ?? 0;
    openIssue(id);
  };
  useLayoutEffect(() => {
    const scroll = boardRef.current?.closest<HTMLElement>('[data-feedback-scroll]');
    if (scroll) scroll.scrollTop = selectedIssueId ? 0 : listOffset.current;
  }, [selectedIssueId]);
  const visibleIssue = model.issues.data?.find(issue => issue.row.rowId === selectedIssueId) ?? null;
  const form = visibleIssue?.form ?? null;
  const visibleRow = visibleIssue?.row ?? null;
  const openPptPreview = (attachmentId: string, page = 1) => {
    if (!form || !visibleRow) return;
    const linked = orderedBoardColumns(form).filter(column => column.dataType === 'file').some(column => {
      try { return parseFeedbackFileIds(visibleRow.values[column.columnId]).includes(attachmentId); }
      catch { return false; }
    });
    if (linked) setPptPreview({ formId: form.formId, rowId: visibleRow.rowId, attachmentId, page });
  };
  const openPostEditor = async (target: FeedbackEditorTarget, formId?: string) => {
    const preparedForm = await model.preparePostForm(formId);
    if (preparedForm) setEditor({ form: preparedForm, target });
  };
  const date = (value: string) => new Date(value).toLocaleDateString('ko-KR');

  return <div ref={boardRef} data-feedback-board className={`${embedded ? '' : 'mx-auto max-w-6xl px-3 py-5 md:px-8 md:py-8'} min-w-0 text-slate-900`}>
    <header className="mb-5 flex min-w-0 items-center gap-3 border-b border-slate-200 pb-4">
      {!embedded && (visibleIssue
        ? <button type="button" onClick={closeIssue} aria-label="목록으로 돌아가기" className="rounded-lg border p-2.5 focus-visible:ring-2"><ArrowLeft className="h-4 w-4" /></button>
        : <Link href="/simulation2" aria-label="워크스페이스로 돌아가기" className="rounded-lg border p-2.5 focus-visible:ring-2"><ArrowLeft className="h-4 w-4" /></Link>)}
      <div className="min-w-0 flex-1"><h1 className="text-lg font-semibold tracking-tight md:text-2xl">{boardKind === 'experiment' ? '실험 게시판' : '연구자 피드백 게시판'}</h1></div>
      <Action label="새로고침" iconOnly disabled={model.pending} onClick={() => void model.refresh()}><RefreshCw className="h-4 w-4" /></Action>
    </header>
    {!!model.error && <ApiErrorNotice error={model.error} />}
    {boardKind === 'experiment' && model.boards.isSuccess && !visibleIssue &&
      <ExperimentFolderPanel key={model.folder?.formId ?? 'root'} model={model}
        onNavigate={id => { setIssueTab('open'); model.setPostPage(1); openFolder(id); }}
        onUpload={() => { setIssueTab('open'); void openPostEditor({ kind: 'post', upload: true }); }} />}
    {model.boards.isError || model.boards.isRefetchError ? <ApiErrorNotice error={model.boards.error} title={`${noun} 목록을 불러올 수 없습니다.`} />
      : model.boards.isPending ? <p role="status" className="rounded-xl border p-6 text-sm">{objectLabel} 불러오는 중…</p>
      : <section aria-label={noun} className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2 md:px-4">
          {experiment ? <p className="px-3 text-sm font-medium">실험 <span className="text-slate-500">{model.total}</span></p> : <div role="group" aria-label="이슈 상태" className="flex flex-wrap gap-1">
            <button type="button" aria-pressed={issueTab === 'open'} onClick={() => { setIssueTab('open'); model.setPostPage(1); if (selectedIssueId) closeIssue(); }} className={`flex min-h-10 items-center gap-2 rounded-md px-3 text-sm font-medium focus-visible:ring-2 focus-visible:ring-blue-600 ${issueTab === 'open' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-900'}`}><CircleDot className="h-4 w-4 text-emerald-600" />Open <span className="text-xs text-slate-500">{model.openCount}</span></button>
            <button type="button" aria-pressed={issueTab === 'closed'} onClick={() => { setIssueTab('closed'); model.setPostPage(1); if (selectedIssueId) closeIssue(); }} className={`flex min-h-10 items-center gap-2 rounded-md px-3 text-sm font-medium focus-visible:ring-2 focus-visible:ring-blue-600 ${issueTab === 'closed' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-900'}`}><CheckCircle2 className="h-4 w-4 text-violet-600" />Closed <span className="text-xs text-slate-500">{model.closedCount}</span></button>
          </div>}
          <Button type="button" size="sm" className="min-h-11 gap-2 bg-emerald-700 text-white hover:bg-emerald-800" disabled={model.pending} onClick={() => { setIssueTab('open'); void openPostEditor({ kind: 'post' }); }}><Plus className="h-4 w-4" />{newPostLabel(boardKind)}</Button>
        </div>
        {model.issues.isError || model.issues.isRefetchError ? <div className="p-4"><ApiErrorNotice error={model.issues.error} /></div>
          : visibleIssue && form && visibleRow ? <article className="space-y-5 p-3 md:p-6">
            <div className="flex justify-between gap-2"><Action label="목록으로" onClick={closeIssue}><ArrowLeft className="h-4 w-4" /></Action>{(visibleRow.authorUserId === user.userId || user.role === 'admin') && <div className="flex gap-2">{visibleRow.authorUserId === user.userId && <Action label={`${noun} 수정`} disabled={model.pending} onClick={() => void openPostEditor({ kind: 'post', row: visibleRow }, form.formId)}><Pencil className="h-4 w-4" /></Action>}<Action label={`${noun} 삭제`} disabled={model.pending} onClick={() => { if (window.confirm(`${objectLabel} 삭제할까요?`)) void model.deletePost(form.formId, visibleRow.rowId, closeIssue); }}><Trash2 className="h-4 w-4" /></Action></div>}</div>
            <div className={`border-b pb-4 ${visibleRow.status === 'emergency_error' ? 'rounded-lg border border-red-300 bg-red-50 p-3 md:p-4' : ''}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex w-full min-w-0 items-start gap-2 sm:w-auto sm:flex-1">
                  {experiment ? <FlaskConical className="mt-1 h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" /> : visibleRow.status === 'closed' ? <CheckCircle2 className="mt-1 h-5 w-5 shrink-0 text-violet-600" /> : visibleRow.status === 'emergency_error' ? <AlertTriangle className="mt-1 h-5 w-5 shrink-0 text-red-700" /> : <CircleDot className="mt-1 h-5 w-5 shrink-0 text-emerald-600" />}
                  <h3 className={`min-w-0 flex-1 break-words text-lg font-semibold ${visibleRow.status === 'emergency_error' ? 'text-red-900' : ''}`}>{boardPostTitle(form, visibleRow)}</h3>
                  {visibleRow.status === 'emergency_error' && <span className="shrink-0 rounded bg-red-700 px-2 py-1 text-xs font-semibold text-white">긴급</span>}
                </div>
                {!experiment && <div className="flex w-full justify-end sm:w-auto"><IssueStatusAction status={visibleRow.status} disabled={model.pending} onClick={() => void model.setStatus(form.formId, visibleRow.rowId, visibleRow.status === 'closed' ? 'open' : 'closed', closeIssue)} /></div>}
              </div>
              <p className="mt-2 text-xs text-slate-500 [overflow-wrap:anywhere]">{feedbackAuthorName(visibleRow)} · {date(visibleRow.createdAt)}</p>
            </div>
            <PostBody form={form} row={visibleRow} onPreviewPptx={id => openPptPreview(id)} />
            <FeedbackMentionTags formId={form.formId} rowId={visibleRow.rowId} revision={visibleRow.updatedAt} />
            <FeedbackComments user={user} form={form} rowId={visibleRow.rowId} onOpenSlide={openPptPreview} />
          </article> : model.issues.isPending ? <p role="status" className="p-6 text-sm">{objectLabel} 불러오는 중…</p> : <>
            <ul className="divide-y divide-slate-200">{model.visibleIssues.map(issue => {
              const fields = boardPostFields(issue.form);
              const isUrgent = issue.row.status === 'emergency_error';
              return <li key={issue.row.rowId} data-feedback-issue-row className={`flex gap-3 px-3 py-4 md:px-4 ${isUrgent ? 'border-l-4 border-red-600 bg-red-50 hover:bg-red-100' : 'hover:bg-slate-50'}`}>
                {experiment ? <FlaskConical className="mt-1 h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" /> : issue.row.status === 'closed' ? <CheckCircle2 className="mt-1 h-5 w-5 shrink-0 text-violet-600" aria-hidden="true" /> : isUrgent ? <AlertTriangle className="mt-1 h-5 w-5 shrink-0 text-red-700" aria-hidden="true" /> : <CircleDot className="mt-1 h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex w-full min-w-0 items-start gap-2 sm:w-auto sm:flex-1">
                      <button type="button" className={`min-h-11 min-w-0 flex-1 break-words text-left text-sm font-semibold hover:underline focus-visible:ring-2 md:text-base ${isUrgent ? 'text-red-900 hover:text-red-700' : 'text-slate-900 hover:text-blue-700'}`} onClick={() => selectPost(issue.row.rowId)}>{boardPostTitle(issue.form, issue.row)}</button>
                      {isUrgent && <span className="shrink-0 rounded bg-red-700 px-2 py-1 text-xs font-semibold text-white">긴급</span>}
                    </div>
                    {!experiment && <div className="flex w-full justify-end sm:w-auto"><IssueStatusAction status={issue.row.status} disabled={model.pending} onClick={() => void model.setStatus(issue.form.formId, issue.row.rowId, issue.row.status === 'closed' ? 'open' : 'closed')} /></div>}
                  </div>
                  {fields.content && issue.row.values[fields.content.columnId] && <p className="mt-1 line-clamp-2 whitespace-pre-wrap break-words text-sm text-slate-600">{issue.row.values[fields.content.columnId]}</p>}
                  <p className="mt-2 text-xs text-slate-500 [overflow-wrap:anywhere]">{feedbackAuthorName(issue.row)} · {date(issue.row.createdAt)}</p>
                </div>
              </li>;
            })}</ul>
            {!model.visibleIssues.length && <div className="px-4 py-14 text-center"><p className="font-medium">{experiment ? '등록된 실험이 없습니다.' : issueTab === 'closed' ? '종료된 이슈가 없습니다.' : '열린 이슈가 없습니다.'}</p></div>}
            <Pagination noun={noun} page={model.postPage} total={model.total} onChange={model.setPostPage} disabled={model.issues.isFetching} />
          </>}
      </section>}
    {editor && <FeedbackEditor key={`${editor.form.formId}:${editor.target.kind}`} form={editor.form} target={editor.target} onClose={() => setEditor(null)} onSaved={() => { setEditor(null); if (selectedIssueId) closeIssue(); setPostPageAfterSave(); }} />}
    {pptPreview && form?.formId === pptPreview.formId && visibleRow?.rowId === pptPreview.rowId && <FeedbackPptPreview key={`${pptPreview.formId}:${pptPreview.rowId}:${pptPreview.attachmentId}:${pptPreview.page}`} user={user} formId={form.formId} rowId={visibleRow.rowId} attachmentId={pptPreview.attachmentId} initialPage={pptPreview.page} postTitle={boardPostTitle(form, visibleRow)} postContent={visibleRow.values[boardPostFields(form).content?.columnId ?? ''] ?? ''} onClose={() => setPptPreview(null)} />}
  </div>;

  function setPostPageAfterSave() {
    model.setPostPage(1);
    void model.refresh();
  }
}
