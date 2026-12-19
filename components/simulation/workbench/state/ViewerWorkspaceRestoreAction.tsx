'use client';

import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { ViewerSnapshotsController } from './useViewerSnapshots';
import type { WorkspaceStatus } from '@/lib/api/workbenchState';

interface ViewerWorkspaceRestoreActionProps {
  isMobilePresentation: boolean;
  loading: boolean;
  saving: boolean;
  message: string | null;
  workspaceStatus: WorkspaceStatus | null;
  onRestore: () => Promise<void>;
  snapshots?: ViewerSnapshotsController;
}

const RESTORE_STATUS_TEXT: Record<WorkspaceStatus, string> = {
  current: '저장한 결과를 여는 중입니다.',
  empty: '저장된 작업이 없습니다.',
  stale: '저장한 결과의 원본을 다시 확인해 주세요.',
  unavailable: '저장한 결과를 열 수 없습니다.',
};

/** Keeps the desktop restore feedback outside the narrow workbench toolbar. */
export function ViewerWorkspaceRestoreAction({
  isMobilePresentation,
  loading,
  saving,
  message,
  workspaceStatus,
  onRestore,
  snapshots,
}: ViewerWorkspaceRestoreActionProps) {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const statusText = loading
    ? '저장한 작업을 확인하는 중입니다.'
    : message ?? (workspaceStatus ? RESTORE_STATUS_TEXT[workspaceStatus] : '저장 상태를 확인했습니다.');

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="shrink-0"
        disabled={loading || saving || snapshots?.busy}
        onClick={() => {
          if (snapshots) { setIsDialogOpen(true); void snapshots.load(); }
          else { if (!isMobilePresentation) setIsDialogOpen(true); void onRestore(); }
        }}
      >
        저장한 작업 열기
      </Button>
      {isMobilePresentation && !snapshots && message && (
        <span role="status" className="max-w-64 text-xs max-md:max-w-36">{message}</span>
      )}
      {(!isMobilePresentation || snapshots) && (
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogContent className="max-h-[85dvh] w-[calc(100vw-2rem)] max-w-md overflow-y-auto">
            <DialogHeader>
              <DialogTitle>저장한 작업 열기</DialogTitle>
              <DialogDescription role="status" className="break-words" aria-live="polite">
                {statusText}
              </DialogDescription>
            </DialogHeader>
            {snapshots && <div className="min-w-0 space-y-3">
              {snapshots.busy && <p role="status">저장한 작업 목록 조회 중…</p>}
              {snapshots.message && <p role="alert" className="break-words">{snapshots.message}</p>}
              {!snapshots.busy && !snapshots.message && snapshots.items.length === 0 && <p>저장된 작업 목록이 없습니다. 이전 마지막 저장도 확인할 수 있습니다.</p>}
              <ul className="space-y-2">{snapshots.items.map(item => <li key={item.snapshotId} className="min-w-0 rounded border p-3">
                <p className="break-words text-sm">{item.name}</p>
                <Button type="button" size="sm" variant="outline" disabled={snapshots.busy || loading}
                  onClick={() => void snapshots.open(item).then(opened => { if (opened) setIsDialogOpen(false); })}>이 작업 열기</Button>
              </li>)}</ul>
              <Button type="button" variant="outline" disabled={loading || snapshots.busy} onClick={() => void onRestore()}>이전 마지막 저장 열기</Button>
              <a href="/experiment-board" className="block text-sm underline">실험 게시판 보기</a>
            </div>}
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
