'use client';

import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { WorkspaceStatus } from '@/lib/api/workbenchState';

interface ViewerWorkspaceRestoreActionProps {
  isMobilePresentation: boolean;
  loading: boolean;
  saving: boolean;
  message: string | null;
  workspaceStatus: WorkspaceStatus | null;
  onRestore: () => Promise<void>;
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
        disabled={loading || saving}
        onClick={() => {
          if (!isMobilePresentation) setIsDialogOpen(true);
          void onRestore();
        }}
      >
        저장한 작업 열기
      </Button>
      {isMobilePresentation && message && (
        <span role="status" className="max-w-64 text-xs max-md:max-w-36">{message}</span>
      )}
      {!isMobilePresentation && (
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogContent className="w-[calc(100vw-2rem)] max-w-md">
            <DialogHeader>
              <DialogTitle>저장한 작업 열기</DialogTitle>
              <DialogDescription role="status" className="break-words" aria-live="polite">
                {statusText}
              </DialogDescription>
            </DialogHeader>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
