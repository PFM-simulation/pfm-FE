'use client';

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { Archive, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ExperimentBoardDialog } from '@/components/pages/experiment-board/ExperimentBoardDialog';
import type { ViewerWorkspaceSelection } from '@/lib/api/workbenchState';
import type { ViewerWorkspaceCapture } from '../workbench/state/ViewerWorkspaceContext';
import { useExperimentSave, type ExperimentCapture } from '../workbench/state/useExperimentSave';

/** PC와 모바일에서 동일한 공개 범위와 저장 상태를 안내한다. */
export function ExperimentSaveAction({ disabled, selection, capture }: {
  disabled: boolean;
  selection: (capture: ViewerWorkspaceCapture) => ViewerWorkspaceSelection | null;
  capture: () => Promise<ExperimentCapture>;
}) {
  const save = useExperimentSave(selection, capture);
  const [open, setOpen] = useState(false);
  const [isBoardOpen, setIsBoardOpen] = useState(false);
  const saveButtonRef = useRef<HTMLButtonElement | null>(null);
  const openBoardAfterCloseRef = useRef(false);
  const [title, setTitle] = useState('저장한 실험');
  const [submitted, setSubmitted] = useState(false);
  useEffect(() => {
    setOpen(false); setIsBoardOpen(false); openBoardAfterCloseRef.current = false;
    setSubmitted(false); setTitle('저장한 실험');
  }, [save.epoch]);
  return <>
    <Button ref={saveButtonRef} variant="outline" size="sm" className="shrink-0 gap-1.5" disabled={disabled || save.pending}
      onClick={() => { setOpen(true); setSubmitted(false); void save.prepare(); }}>
      <Archive className="h-4 w-4" aria-hidden="true" />실험 저장
    </Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-h-[90dvh] max-w-lg overflow-y-auto" onCloseAutoFocus={event => {
        // 저장 창이 닫힌 뒤 게시판을 열어 포커스 충돌을 막고 원래 작업 버튼으로 복귀한다.
        event.preventDefault();
        saveButtonRef.current?.focus();
        if (openBoardAfterCloseRef.current) {
          openBoardAfterCloseRef.current = false;
          setIsBoardOpen(true);
        }
      }}>
        <DialogHeader><DialogTitle>NAS에 실험 저장</DialogTitle>
          <DialogDescription>로그인한 모든 사용자가 보는 공동 게시판에 저장합니다. 해당 실행의 전체 결과 파일, 실행 당시 파라미터, 현재 화면 이미지와 뷰어 설정을 함께 보관합니다.</DialogDescription></DialogHeader>
        {save.saved ? <div className="space-y-4" role="status"><p>저장 요청을 접수했습니다. 화면을 닫아도 서버에서 저장을 계속합니다.</p>
          <Button onClick={() => { openBoardAfterCloseRef.current = true; setOpen(false); }}>게시판에서 저장 상태 확인</Button></div> : <>
          <p className="text-sm text-muted-foreground">전체 결과를 확정하려면 실행과 추가 분석이 종료되거나 일시 정지된 상태여야 합니다.</p>
          <label className="space-y-2 text-sm">실험 제목<Input value={title} maxLength={200} disabled={submitted || save.pending}
            onChange={event => setTitle(event.target.value)} /></label>
          {save.request && <Image unoptimized width={1600} height={1200} src={`data:image/png;base64,${save.request.screenshotPng}`} alt="저장할 실험 화면" className="h-auto max-h-64 w-full rounded-md border object-contain" />}
          {save.pending && <p role="status" className="flex gap-2"><Loader2 className="h-4 w-4 animate-spin" />{save.request ? '저장 요청을 보내고 있습니다…' : '현재 화면을 준비하고 있습니다…'}</p>}
          {save.error && <p role="alert" className="text-sm text-destructive">{save.error}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" disabled={save.pending} onClick={() => { setSubmitted(false); void save.prepare(); }}>화면 다시 가져오기</Button>
            <Button disabled={save.pending || !save.request || !title.trim()} onClick={() => { setSubmitted(true); void save.submit(title); }}>{submitted ? '저장 요청 다시 보내기' : '공동 게시판에 저장'}</Button>
          </div>
        </>}
      </DialogContent>
    </Dialog>
    <ExperimentBoardDialog open={isBoardOpen} onOpenChange={setIsBoardOpen} initialSaveId={save.saved?.saveId ?? null} />
  </>;
}
