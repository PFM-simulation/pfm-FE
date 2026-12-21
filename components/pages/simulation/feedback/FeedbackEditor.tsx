'use client';

import { AlertTriangle, Move, MoveDiagonal2, Paperclip, Save } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import type { FeedbackForm, FeedbackFormColumn } from '@/lib/api/feedbackForms';
import { FeedbackAttachments } from './FeedbackAttachments';
import { FeedbackMentionPicker } from './FeedbackMentionPicker';
import { boardPostFields, boardPostNoun, newPostLabel, orderedBoardColumns, parseFeedbackFileIds } from './feedbackBoardModel';
import { useFeedbackEditor, type FeedbackEditorTarget } from './useFeedbackEditor';
import { useFeedbackDialogPosition } from './useFeedbackDialogPosition';
import { ExperimentFilePicker } from './ExperimentFilePicker';
import { groupExperimentColumns, isExperimentBoard } from './experimentBoardTabs';
import { ExperimentCodeVersionImport } from './ExperimentCodeVersionImport';

const editorLayout = {
  defaultWidth: 'min(42rem, calc(100vw - 24px))',
  defaultMaxHeight: 'calc(var(--ui-viewport-height, 100dvh) - 24px)',
  minWidth: 300,
  minHeight: 280,
};

function FileField({ formId, value, onChange, editor, label }: { formId: string; value: string; onChange: (value: string) => void; editor: ReturnType<typeof useFeedbackEditor>; label: string }) {
  let ids: string[];
  try { ids = parseFeedbackFileIds(value); }
  catch { return <p role="alert" className="text-sm text-red-700">첨부 목록 형식이 올바르지 않습니다. 관리자에게 문의해 주세요.</p>; }
  return <div className="space-y-2">
    <label className={`inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-lg border bg-white px-3 py-2 text-xs focus-within:ring-2 focus-within:ring-blue-600 ${editor.pending ? 'pointer-events-none opacity-50' : ''}`}>
      <Paperclip className="h-4 w-4" aria-hidden /><span>파일 첨부</span>
      <input type="file" multiple className="sr-only" aria-label={`${label} 파일 첨부`} disabled={editor.pending || ids.length >= 10}
        onChange={async event => { const files = Array.from(event.target.files ?? []); event.target.value = ''; const added = await editor.attachments.upload(files, ids.length); onChange(JSON.stringify([...ids, ...added])); }} />
    </label>
    <span className="ml-2 text-xs text-slate-500">{ids.length}/10 · 파일당 50MiB</span>
    <FeedbackAttachments formId={formId} ids={ids} disabled={editor.pending} onRemove={async id => { if (await editor.attachments.remove(id)) onChange(JSON.stringify(ids.filter(item => item !== id))); }} />
  </div>;
}

export function FeedbackEditor({ form, target, onSaved, onClose }: { form: FeedbackForm; target: FeedbackEditorTarget; onSaved: () => void; onClose: () => void }) {
  const editor = useFeedbackEditor(form, target, onSaved, onClose);
  const isPost = target.kind === 'post';
  const isEditing = target.kind === 'post' ? Boolean(target.row) : Boolean(target.comment);
  const { title, content } = boardPostFields(form);
  const commentTitle = target.kind === 'comment' && target.rowId ? '게시글 댓글 작성' : '게시판 댓글 작성';
  const slide = target.kind === 'comment' ? target.slide ?? (target.comment?.slidePage ? { page: target.comment.slidePage } : null) : null;
  const experimentGroups = isPost && isExperimentBoard(form) ? groupExperimentColumns(form) : null;
  const requiresCodeVersion = Boolean(experimentGroups) && !isEditing;
  const renderField = (column: FeedbackFormColumn) => <div key={column.columnId} className="min-w-0 space-y-2">
    <Label htmlFor={`field-${column.columnId}`} className="text-sm">{column.name}{(column.isRequired || (requiresCodeVersion && column.name.trim() === '코드 버전')) && <span className="ml-1 text-red-600">*</span>}</Label>
    {column.description && <p className="text-xs text-slate-500">{column.description}</p>}
    {experimentGroups && column.name.trim() === '코드 버전' && column.dataType === 'text' && <ExperimentCodeVersionImport
      disabled={editor.pending} onApply={value => editor.setValues(current => ({ ...current, [column.columnId]: value }))} />}
    {column.dataType === 'file'
      ? <FileField formId={form.formId} label={column.name} value={editor.values[column.columnId] ?? ''} editor={editor} onChange={value => editor.setValues(current => ({ ...current, [column.columnId]: value }))} />
      : <Textarea id={`field-${column.columnId}`} required={column.isRequired || (requiresCodeVersion && column.name.trim() === '코드 버전')} className={`${experimentGroups ? 'min-h-11' : 'min-h-20'} text-sm`} value={editor.values[column.columnId] ?? ''} onChange={event => editor.setValues(current => ({ ...current, [column.columnId]: event.target.value }))} />}
  </div>;
  const windowLabel = isPost ? (target.row ? `${boardPostNoun(form.boardKind)} 수정` : target.upload ? '파일 올리기' : newPostLabel(form.boardKind)) : (target.comment ? '댓글 수정' : commentTitle);
  // Same move/resize behavior as the feedback board; no dimming overlay so the screen behind stays visible for capture.
  const drag = useFeedbackDialogPosition(true, editorLayout);
  return <Dialog open onOpenChange={open => { if (!open) void editor.close(); }}>
    <DialogContent
      ref={drag.contentRef}
      showOverlay={false}
      data-feedback-editor="true"
      className="flex max-w-none flex-col overflow-hidden rounded-lg bg-white p-0 text-slate-900 shadow-lg [&_.ui-dialog-close]:z-10"
      style={{ ...drag.positionStyle, ...drag.sizeStyle, padding: 0, gap: 0, overflow: 'hidden', animation: 'none', transition: 'none' }}
      onInteractOutside={event => event.preventDefault()}
      onEscapeKeyDown={event => { if (editor.pending) event.preventDefault(); }}
    >
      <header aria-label={`${windowLabel} 창 조작`} className="flex h-11 shrink-0 items-center border-b bg-slate-50 pr-10">
        <button type="button" aria-label={`${windowLabel} 창 이동`} aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown Home" title="드래그 또는 방향키로 이동 · Home으로 중앙 배치" className={`flex h-11 min-w-0 flex-1 touch-none select-none items-center gap-2 px-3 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 ${drag.isDragging ? 'cursor-grabbing' : 'cursor-grab'}`} {...drag.moveHandleProps}><Move className="h-4 w-4" aria-hidden="true" /><span>{windowLabel}</span><span className="text-xs font-normal text-slate-500">드래그하여 이동</span></button>
        <button type="button" aria-label={`${windowLabel} 창 크기 조절`} aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown Home" title="드래그 또는 방향키로 크기 조절 · Home으로 기본 크기 복원" data-resizing={drag.isResizing} className="flex h-11 w-11 shrink-0 cursor-nwse-resize touch-none select-none items-center justify-center hover:bg-slate-200 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2" {...drag.resizeHandleProps}><MoveDiagonal2 className="h-4 w-4" aria-hidden="true" /></button>
      </header>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6">
      <DialogHeader><DialogTitle>{windowLabel}</DialogTitle><DialogDescription>{form.name}{!isPost && (target.rowId ? ' · 이 게시글에 남기는 댓글입니다.' : ' · 게시판 전체에 공유하는 댓글입니다.')}</DialogDescription></DialogHeader>
      <form className="min-w-0 space-y-5" onSubmit={event => { event.preventDefault(); void editor.save(); }}>
        <fieldset disabled={editor.pending || editor.isContentSaved} className="min-w-0 space-y-4">
          {isPost && title && content ? <>
            {experimentGroups && target.upload && <ExperimentFilePicker form={form} editor={editor} />}
            <div className="min-w-0 space-y-2"><Label htmlFor="board-post-title">제목 <span className="text-red-600">*</span></Label><Input id="board-post-title" required value={editor.values[title.columnId] ?? ''} onChange={event => editor.setValues(current => ({ ...current, [title.columnId]: event.target.value }))} /></div>
            <div className="min-w-0 space-y-2"><Label htmlFor="board-post-content">내용 <span className="text-red-600">*</span></Label><Textarea id="board-post-content" required className="min-h-40 text-sm" value={editor.values[content.columnId] ?? ''} onChange={event => editor.setValues(current => ({ ...current, [content.columnId]: event.target.value }))} /></div>
            {!isEditing && <button type="button" aria-pressed={editor.isUrgent} onClick={() => editor.setIsUrgent(value => !value)} className={`inline-flex min-h-10 items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 ${editor.isUrgent ? 'border-red-600 bg-red-50 text-red-800' : 'border-slate-300 bg-white text-slate-700 hover:border-red-400 hover:text-red-700'}`}><AlertTriangle className="h-4 w-4" aria-hidden="true" />긴급</button>}
            {experimentGroups
              ? <>
                {/* 실험 게시판은 상세 화면의 7개 탭과 같은 묶음으로 입력란을 보여 준다. */}
                {experimentGroups.tabs.filter(tab => tab.items.some(item => item.column)).map(tab => <fieldset key={tab.id} className="min-w-0 space-y-3 rounded-lg border border-slate-200 p-3">
                  <legend className="px-1 text-sm font-semibold text-emerald-800">{tab.label}</legend>
                  {tab.items.map(item => item.column && renderField(item.column))}
                </fieldset>)}
                {experimentGroups.others.map(renderField)}
              </>
              : orderedBoardColumns(form).filter(column => column.columnId !== title.columnId && column.columnId !== content.columnId).map(renderField)}
          </> : isPost ? <p role="alert" className="text-sm text-red-700">제목과 내용 항목을 준비하지 못했습니다. 다시 시도해 주세요.</p> : <>
            {slide && <p className="rounded-md bg-blue-50 px-3 py-2 text-sm text-blue-900">PPT {slide.page}페이지에 남기는 댓글입니다.</p>}
            <Label htmlFor="board-comment">댓글</Label><Textarea id="board-comment" required maxLength={5000} className="min-h-32 text-sm" value={editor.content} onChange={event => editor.setContent(event.target.value)} />
            <FileField formId={form.formId} label="댓글" value={JSON.stringify(editor.attachmentIds)} editor={editor} onChange={value => editor.setAttachmentIds(parseFeedbackFileIds(value))} />
          </>}
        </fieldset>
        {(isPost || (target.kind === 'comment' && target.rowId)) && <FeedbackMentionPicker formId={form.formId}
          selected={editor.mentions.selected} onChange={editor.mentions.setSelected}
          disabled={editor.pending || editor.mentions.loading || !!editor.mentions.loadError} />}
        {editor.mentions.loading && <p role="status" className="text-sm">태그를 불러오는 중…</p>}
        {!!editor.mentions.loadError && <div><ApiErrorNotice error={editor.mentions.loadError} compact /><Button type="button" variant="outline" onClick={editor.mentions.retryLoad}>태그 다시 불러오기</Button></div>}
        {editor.isContentSaved && <p role="status" className="text-sm text-slate-600">내용은 저장되었습니다. 태그·알림이나 긴급 표시를 다시 시도할 수 있습니다.</p>}
        {!!editor.error && <ApiErrorNotice error={editor.error} compact />}
        <div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={editor.pending} onClick={() => void editor.close()}>{editor.isContentSaved ? '닫기' : '취소'}</Button><Button type="submit" disabled={editor.pending || editor.mentions.loading || !!editor.mentions.loadError || (isPost && (!title || !content))} className="gap-2 bg-blue-700 hover:bg-blue-800"><Save className="h-4 w-4" />{editor.pending ? '저장 중…' : editor.isNotificationPending ? '태그·알림 재시도' : editor.isPostCreated ? '긴급 표시 재시도' : isEditing ? '수정' : '등록'}</Button></div>
      </form>
      </div>
    </DialogContent>
  </Dialog>;
}
