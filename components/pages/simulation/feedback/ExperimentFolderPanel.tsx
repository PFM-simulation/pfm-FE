'use client';

import { useState } from 'react';
import { ArrowUp, ChevronRight, Folder, FolderPlus, Home, Search, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';
import type { useFeedbackBoard } from './useFeedbackBoard';

type Props = {
  model: ReturnType<typeof useFeedbackBoard>;
  onNavigate: (id: string | null) => void;
  onUpload: () => void;
};

export function ExperimentFolderPanel({ model, onNavigate, onUpload }: Props) {
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [name, setName] = useState('');
  const [search, setSearch] = useState('');
  const id = model.folder?.formId ?? null;
  const path = model.tree.path(id);
  const children = model.tree.children(id);
  const query = search.trim().normalize('NFC').toLowerCase();
  const matches = children.filter(child => child.name.normalize('NFC').toLowerCase().includes(query));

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
        {matches.map(child => <button type="button" key={child.formId} onClick={() => onNavigate(child.formId)}
          className="flex min-h-14 min-w-0 items-center gap-3 rounded-lg border border-slate-200 px-3 py-2 text-left text-sm font-medium hover:border-blue-300 hover:bg-blue-50 focus-visible:ring-2 focus-visible:ring-blue-600">
          <Folder className="h-6 w-6 shrink-0 fill-amber-200 text-amber-500" strokeWidth={1.5} />
          <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{child.name}</span><ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
        </button>)}
      </div>
      {!matches.length && <p role="status" className="py-3 text-center text-sm text-slate-500">일치하는 폴더가 없습니다.</p>}
    </div> : !id && <p className="border-t px-4 py-3 text-sm text-slate-600">조성별로 폴더를 만든 뒤 실험 글과 결과 파일을 함께 보관하세요.</p>}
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
