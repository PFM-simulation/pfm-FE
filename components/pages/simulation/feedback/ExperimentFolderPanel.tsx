'use client';

import { useState } from 'react';
import { ArrowUp, ChevronRight, Folder, FolderPlus, Home, Search, Trash2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import type { FeedbackForm } from '@/lib/api/feedbackForms';
import type { useFeedbackBoard } from './useFeedbackBoard';

type Props = {
  model: ReturnType<typeof useFeedbackBoard>;
  onNavigate: (id: string | null) => void;
  onUpload: () => void;
};

export function ExperimentFolderPanel({ model, onNavigate, onUpload }: Props) {
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<FeedbackForm | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [name, setName] = useState('');
  const [search, setSearch] = useState('');
  const { folder } = model;
  const id = folder?.formId ?? null;
  const path = model.tree.path(id);
  const children = model.tree.children(id);
  const query = search.trim().normalize('NFC').toLowerCase();
  const matches = children.filter(child => child.name.normalize('NFC').toLowerCase().includes(query));
  const hasChildren = deleting && model.tree.children(deleting.formId).length > 0;
  const hasPosts = deleting?.formId === id && model.total > 0;

  function confirmDelete(target: FeedbackForm) {
    setError(null);
    setDeleting(target);
  }

  async function removeFolder() {
    if (saving || !deleting || hasChildren || hasPosts) return;
    setSaving(true);
    setError(null);
    try {
      await model.deleteFolder(deleting);
      setDeleting(null);
      if (deleting.formId === id) onNavigate(path.at(-2)?.formId ?? null);
    } catch (failure) {
      setError(failure);
    } finally {
      setSaving(false);
    }
  }

  async function create() {
    if (saving || !name.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const newId = await model.createFolder(name);
      setCreating(false);
      onNavigate(newId);
    } catch (failure) {
      setError(failure);
    } finally {
      setSaving(false);
    }
  }

  return <section aria-label="실험 폴더" className="mb-4 min-w-0 rounded-xl border border-slate-200 bg-white shadow-sm">
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-xl bg-slate-50 px-3 py-2 sm:px-4">
      <nav aria-label="실험 폴더 경로" className="flex min-w-0 flex-1 basis-60 flex-wrap items-center gap-1 text-sm">
        <Button type="button" variant="ghost" size="icon" className="h-10 w-10" aria-label="상위 폴더" disabled={!id}
          onClick={() => onNavigate(path.at(-2)?.formId ?? null)}><ArrowUp className="h-4 w-4" /></Button>
        <button type="button" className="flex min-h-10 items-center gap-2 rounded px-1 font-medium hover:underline"
          aria-current={!id ? 'page' : undefined} onClick={() => onNavigate(null)}>
          <Home className="h-4 w-4 text-blue-700" />전체 폴더
        </button>
        {path.map(item => <span key={item.formId} className="flex min-w-0 items-center gap-1">
          <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
          <button type="button" className="min-h-10 min-w-0 rounded px-1 text-left [overflow-wrap:anywhere] hover:underline aria-[current]:font-semibold"
            aria-current={item.formId === id ? 'page' : undefined} onClick={() => onNavigate(item.formId)}>{item.name}</button>
        </span>)}
      </nav>
      <div className="flex flex-wrap gap-2">
        {model.canDeleteFolder && folder && <Button type="button" variant="outline" size="sm"
          className="min-h-10 bg-white text-red-700 hover:bg-red-50 hover:text-red-800" disabled={model.pending}
          onClick={() => confirmDelete(folder)}><Trash2 />폴더 삭제</Button>}
        <Button type="button" variant="outline" size="sm" className="min-h-10 gap-2 bg-white" disabled={model.pending}
          onClick={() => { setName(''); setError(null); setCreating(true); }}><FolderPlus className="h-4 w-4" />새 폴더</Button>
        <Button type="button" size="sm" className="min-h-10 gap-2 bg-blue-700 text-white hover:bg-blue-800" disabled={model.pending}
          onClick={onUpload}><Upload className="h-4 w-4" />파일 올리기</Button>
      </div>
    </div>
    {children.length ? <div className="border-t p-3 sm:p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">폴더 <span className="ml-1 tabular-nums text-blue-700">{query ? matches.length + ' / ' : ''}{children.length}</span></h2>
        <label className="relative min-w-0 flex-1 basis-36 sm:max-w-64"><Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <Input type="search" aria-label="현재 폴더에서 검색" placeholder="폴더 이름 검색" value={search}
            className="h-10 pl-9 text-sm" onChange={event => setSearch(event.target.value)} /></label>
      </div>
      <div className="grid max-h-[min(18rem,32dvh)] gap-2 overflow-y-auto p-1 [grid-template-columns:repeat(auto-fill,minmax(min(100%,12rem),1fr))]">
        {matches.map(child => <div key={child.formId} className="flex min-w-0 items-center rounded-lg border border-slate-200 hover:border-blue-300">
          <button type="button" onClick={() => onNavigate(child.formId)}
            className="flex min-h-14 min-w-0 flex-1 items-center gap-3 self-stretch rounded-lg px-3 py-2 text-left text-sm font-medium hover:bg-blue-50 focus-visible:ring-2 focus-visible:ring-blue-600">
            <Folder className="h-6 w-6 shrink-0 fill-amber-200 text-amber-500" strokeWidth={1.5} />
            <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{child.name}</span><ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
          </button>
          {model.canDeleteFolder && <Button type="button" variant="ghost" size="icon" disabled={model.pending}
            className="mr-1 h-10 w-10 shrink-0 text-slate-500 hover:bg-red-50 hover:text-red-700"
            aria-label={child.name + ' 폴더 삭제'} title="폴더 삭제" onClick={() => confirmDelete(child)}><Trash2 /></Button>}
        </div>)}
      </div>
      {!matches.length && <p role="status" className="py-3 text-center text-sm text-slate-500">일치하는 폴더가 없습니다.</p>}
    </div> : !id && <p className="border-t px-4 py-3 text-sm text-slate-600">조성별로 폴더를 만든 뒤 실험 글과 결과 파일을 함께 보관하세요.</p>}
    <Dialog open={!!deleting} onOpenChange={open => { if (!saving && !open) setDeleting(null); }}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>실험 폴더 삭제</DialogTitle>
          <DialogDescription className="[overflow-wrap:anywhere]">
            ‘{deleting?.name}’ 폴더{hasChildren || hasPosts
              ? '에 ' + (hasChildren ? '하위 폴더가' : '실험 글이') + ' 있어 삭제할 수 없습니다.'
              : '를 삭제할까요? 실험 글과 하위 폴더가 없는 빈 폴더만 삭제할 수 있습니다.'}
          </DialogDescription>
        </DialogHeader>
        {!!error && <ApiErrorNotice error={error} compact />}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" disabled={saving} onClick={() => setDeleting(null)}>
            {hasChildren || hasPosts ? '닫기' : '취소'}
          </Button>
          {!hasChildren && !hasPosts && <Button type="button" variant="destructive" disabled={saving || model.pending}
            onClick={() => void removeFolder()}>{saving ? '삭제 중…' : '삭제'}</Button>}
        </div>
      </DialogContent>
    </Dialog>
    <Dialog open={creating} onOpenChange={open => { if (!saving) setCreating(open); }}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>새 폴더</DialogTitle>
          <DialogDescription className="[overflow-wrap:anywhere]">전체 폴더{path.map(item => ' / ' + item.name).join('')}</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={event => { event.preventDefault(); void create(); }}>
          <label className="block text-sm font-medium">폴더 이름
            <Input autoFocus required maxLength={200} value={name} disabled={saving} className="mt-2" placeholder="예) Al-Si 7%"
              onChange={event => { setName(event.target.value); setError(null); }} /></label>
          {!!error && <ApiErrorNotice error={error} compact />}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={saving} onClick={() => setCreating(false)}>취소</Button>
            <Button type="submit" disabled={saving || !name.trim()}>{saving ? '생성 중…' : '폴더 만들기'}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  </section>;
}
