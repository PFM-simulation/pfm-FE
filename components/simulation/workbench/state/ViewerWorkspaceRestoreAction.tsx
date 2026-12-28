'use client';

import { useState } from 'react';
import { FolderOpen } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { ViewerSnapshotsController } from './useViewerSnapshots';

/** 원본을 조회하기 전에 개인 목록과 저장 시각만 보여준다. */
export function ViewerWorkspaceRestoreAction({ loading, snapshots, compact = false }: {
  loading: boolean;
  snapshots: ViewerSnapshotsController;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return <>
    <Button type="button" variant="outline" size="sm" className="shrink-0" aria-label="저장한 작업 열기" title="저장한 작업 열기"
      disabled={loading || snapshots.busy} onClick={() => { setOpen(true); void snapshots.load(); }}>
      {compact ? <FolderOpen aria-hidden="true" className="h-4 w-4" /> : '저장한 작업 열기'}
    </Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="flex max-h-[85dvh] w-[calc(100vw-2rem)] max-w-xl flex-col overflow-hidden">
        <DialogHeader className="pr-6 text-left">
          <DialogTitle>저장한 작업 열기</DialogTitle>
          <DialogDescription>직접 저장한 세션을 선택하면 해당 실행 화면이 열립니다.</DialogDescription>
        </DialogHeader>
        {snapshots.message && <p role="alert" className="break-words text-sm">{snapshots.message}</p>}
        {snapshots.busy && <p role="status" className="text-sm">작업 확인 중…</p>}
        {!snapshots.busy && !snapshots.message && snapshots.items.length === 0 && <p className="py-6 text-center text-sm">저장한 작업이 없습니다.</p>}
        <ul aria-label="저장한 작업 목록" className="min-h-0 divide-y overflow-y-auto overscroll-contain">
          {snapshots.items.map(item => <li key={item.snapshotId} className="flex items-center gap-2">
            <button type="button" disabled={snapshots.busy || loading} className="min-w-0 flex-1 rounded px-2 py-3 text-left hover:bg-slate-50"
              onClick={() => void snapshots.open(item).then(opened => { if (opened) setOpen(false); })}>
              <span className="block break-words text-sm font-medium">{item.name}</span>
              <time className="text-xs text-slate-500" dateTime={item.updatedAt}>{new Date(item.updatedAt).toLocaleString()}</time>
            </button>
            <Button size="sm" variant="ghost" aria-label={`${item.name} 저장 목록에서 삭제`} disabled={snapshots.busy || loading}
              onClick={() => { if (window.confirm(`‘${item.name}’ 작업을 저장 목록에서 삭제할까요?`)) void snapshots.remove(item); }}>삭제</Button>
          </li>)}
        </ul>
      </DialogContent>
    </Dialog>
  </>;
}
