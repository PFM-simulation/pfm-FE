'use client';

import { useState } from 'react';
import { Save, Plus, Trash2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import type { FeedbackForm, FeedbackFormColumn, FeedbackColumnDataType, CreateFeedbackFormColumnBody } from '@/lib/api/feedbackForms';
import { boardPostFields, type FeedbackBoardUser, orderedBoardColumns } from './feedbackBoardModel';
import { useFeedbackBoardManager } from './useFeedbackBoardManager';

function ColumnEditor({ column, pending, save, remove }: { column?: FeedbackFormColumn; pending: boolean; save: (body: CreateFeedbackFormColumnBody) => Promise<boolean>; remove?: () => void }) {
  const [name, setName] = useState(column?.name ?? '');
  const [description, setDescription] = useState(column?.description ?? '');
  const [dataType, setDataType] = useState<FeedbackColumnDataType>(column?.dataType ?? 'text');
  const [isRequired, setIsRequired] = useState(column?.isRequired ?? false);
  const [order, setOrder] = useState(column?.displayOrder ?? 0);
  return <form className="space-y-2 border-t py-3" onSubmit={async event => { event.preventDefault(); if (await save({ name: name.trim(), description: description || null, dataType, isRequired, displayOrder: order }) && !column) { setName(''); setDescription(''); setDataType('text'); setIsRequired(false); } }}>
    <fieldset disabled={pending} className="min-w-0 space-y-2">
      <Input aria-label={column ? `${column.name} 항목 이름` : '새 항목 이름'} placeholder="입력 항목 이름" required maxLength={200} value={name} onChange={event => setName(event.target.value)} className="text-sm" />
      <Input aria-label={`${column?.name ?? '새 항목'} 설명`} placeholder="설명 (선택)" maxLength={2000} value={description} onChange={event => setDescription(event.target.value)} className="text-sm" />
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <select aria-label={`${column?.name ?? '새 항목'} 타입`} className="h-9 rounded-md border bg-white px-2" value={dataType} onChange={event => setDataType(event.target.value as FeedbackColumnDataType)}>
          <option value="text">텍스트</option><option value="number">숫자</option><option value="boolean">참/거짓</option><option value="datetime">일시</option><option value="json">구조화 텍스트</option><option value="file">파일·사진</option>
        </select>
        <Input type="number" aria-label={`${column?.name ?? '새 항목'} 순서`} className="h-9 w-20 text-xs" step={1} required value={order} onChange={event => setOrder(event.target.valueAsNumber)} />
        <label className="flex min-h-9 items-center gap-2"><input type="checkbox" checked={isRequired} onChange={event => setIsRequired(event.target.checked)} />필수</label>
        <Button size="icon" type="submit" className="ml-auto h-9 w-9" aria-label={column ? `${column.name} 항목 저장` : '입력 항목 추가'}>{column ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}</Button>
        {remove && <Button variant="ghost" size="icon" type="button" className="h-9 w-9 text-red-700" aria-label={`${column?.name} 항목 삭제`} onClick={remove}><Trash2 className="h-4 w-4" /></Button>}
      </div>
    </fieldset>
  </form>;
}

export function FeedbackBoardManager({ initial, folderId, user, onSaved, onClose }: { initial: FeedbackForm | null; folderId: string; user: FeedbackBoardUser; onSaved: (id: string) => void; onClose: () => void }) {
  const model = useFeedbackBoardManager(initial, user, onSaved, folderId);
  const postFields = model.form ? boardPostFields(model.form) : null;
  return <Dialog open onOpenChange={open => { if (!open && !model.pending) onClose(); }}>
    <DialogContent className="max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-2xl overflow-y-auto" onInteractOutside={event => event.preventDefault()}>
      <DialogHeader><DialogTitle>{initial ? '게시판 설정' : '게시판 만들기'}</DialogTitle><DialogDescription>게시판 이름과 접근 역할을 설정하고 추가 입력 항목을 구성합니다.</DialogDescription></DialogHeader>
      {!!model.error && <ApiErrorNotice error={model.error} compact />}
      <form className="space-y-3" onSubmit={event => { event.preventDefault(); void model.save(); }}>
        <fieldset disabled={model.pending} className="space-y-3">
          <div className="space-y-1"><Label htmlFor="board-name">게시판 이름</Label><Input id="board-name" required maxLength={200} value={model.name} onChange={event => model.setName(event.target.value)} /></div>
          <div className="space-y-1"><Label htmlFor="board-description">설명</Label><Textarea id="board-description" maxLength={2000} value={model.description} onChange={event => model.setDescription(event.target.value)} /></div>
          <div className="space-y-2"><p className="text-sm font-medium">접근 가능한 역할</p><div className="flex flex-wrap gap-4">{(['KMU_CMSL', 'ADMIN'] as const).map(role => <label key={role} className="flex min-h-9 items-center gap-2 text-sm"><input type="checkbox" checked={model.roles.includes(role)} disabled={role === user.role.toUpperCase()} onChange={event => model.setRoles(current => event.target.checked ? [...current, role] : current.filter(item => item !== role))} />{role === 'ADMIN' ? '관리자' : 'CMSL 연구자'}</label>)}</div></div>
          <Button type="submit" aria-label="게시판 저장" className="gap-2"><Save className="h-4 w-4" /><span className="hidden md:inline">게시판 저장</span></Button>
        </fieldset>
      </form>
      {model.form && <section className="min-w-0 space-y-1"><h3 className="font-semibold">게시글 입력 항목</h3><p className="pb-2 text-xs text-slate-500">제목과 내용은 글쓰기·수정 진입 시 필수 항목으로 준비됩니다. 사진 등 추가 항목은 개별 저장하세요.</p>
        {orderedBoardColumns(model.form).filter(column => column.columnId !== postFields?.title?.columnId && column.columnId !== postFields?.content?.columnId).map(column => <ColumnEditor key={`${column.columnId}:${column.updatedAt}`} column={column} pending={model.pending} save={body => model.saveColumn(column.columnId, body)} remove={() => { if (window.confirm(`“${column.name}” 항목을 삭제할까요? 기존 값은 화면에서 숨겨집니다.`)) void model.deleteColumn(column.columnId); }} />)}
        <ColumnEditor pending={model.pending} save={body => model.saveColumn(null, body)} />
      </section>}
      <Button type="button" variant="outline" disabled={model.pending} onClick={onClose}>닫기</Button>
    </DialogContent>
  </Dialog>;
}
