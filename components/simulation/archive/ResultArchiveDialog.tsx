'use client';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Archive } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { downloadResultArchive, prepareResultArchive, type ResultArchiveExportRequest } from '@/lib/api/resultArchives';
import type { ResultRenderedFrame } from '@/lib/api/resultAnalysis';
import { getAuthSessionEpoch, subscribeAuthSessionChanged } from '@/lib/authSessionEvents';

/** Metadata review precedes bounded export; opening/closing never changes a simulation. */
export function ResultArchiveDialog({ sessionId, scopeKey, getFrame, assessmentId }: { assessmentId?: string; sessionId: string; scopeKey: string; getFrame: () => ResultRenderedFrame | null }) {
  const epoch = useSyncExternalStore(subscribeAuthSessionChanged, getAuthSessionEpoch, getAuthSessionEpoch);
  const [open, setOpen] = useState(false), [limit, setLimit] = useState(8), [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null), [done, setDone] = useState(false);
  const [prepared, setPrepared] = useState<{ frame: ResultRenderedFrame; request: ResultArchiveExportRequest } | null>(null);
  const pending = useRef<AbortController | null>(null);
  const latest = useRef(getFrame); latest.current = getFrame;
  useEffect(() => {
    pending.current?.abort(); pending.current = null; setOpen(false); setBusy(false); setPrepared(null); setError(null); setDone(false);
    return () => pending.current?.abort();
  }, [sessionId, scopeKey, assessmentId, epoch]);
  const close = (next: boolean) => {
    setOpen(next);
    if (!next) { pending.current?.abort(); pending.current = null; setBusy(false); setPrepared(null); setError(null); setDone(false); }
  };
  const run = async (download: boolean) => {
    if (pending.current) return;
    const frame = download ? prepared?.frame : latest.current();
    if (!frame || JSON.stringify(frame) !== JSON.stringify(latest.current())) { setError('현재 출력을 완전히 불러온 뒤 대표 프레임을 다시 선택해 주세요.'); return; }
    const controller = new AbortController(); pending.current = controller; setBusy(true); setError(null); setDone(false);
    const current = () => pending.current === controller && !controller.signal.aborted && getAuthSessionEpoch() === epoch;
    try {
      if (!download) {
        const request = await prepareResultArchive(sessionId, frame, limit, controller.signal);
        if (current()) setPrepared({ frame, request: assessmentId ? {...request, assessmentId} : request });
      } else if (prepared) {
        const file = await downloadResultArchive(frame.resultId, prepared.request, controller.signal);
        if (!current()) return;
        const url = URL.createObjectURL(file.blob), link = document.createElement('a');
        link.href = url; link.download = file.filename; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); setDone(true);
      }
    } catch (cause) {
      if (current()) setError(cause instanceof Error ? cause.message : '결과 보관을 다시 시도해 주세요.');
    } finally { if (current()) { pending.current = null; setBusy(false); } }
  };
  return <Dialog open={open} onOpenChange={close}><DialogTrigger asChild><Button variant="outline" size="sm" className="min-h-9 shrink-0 max-sm:min-h-11" aria-label="대표 결과 보관"><Archive className="mr-1 h-4 w-4" />결과 보관</Button></DialogTrigger>
    <DialogContent className="max-h-[90dvh] w-[calc(100%-1rem)] overflow-y-auto sm:max-w-lg"><DialogTitle>대표 결과 보관</DialogTitle><DialogDescription>{assessmentId ? '선택한 평가의 TXT·JSON과 현재 필드의 대표 원본을 ZIP으로 보관합니다.' : '현재 필드의 저장된 원본 일부와 입력·버전·수치 근거를 ZIP으로 보관합니다.'}</DialogDescription>
      <p className="text-sm leading-6">처음·마지막·현재 출력과 중간 표본을 선택합니다. 출력 번호의 분포를 기준으로 하며 액상 50% 같은 상변태 사건을 탐지한 결과는 아닙니다.</p>
      <label className="flex flex-wrap items-center gap-3 text-sm">최대 프레임 수<select className="min-h-11 rounded border bg-background px-3" aria-label="최대 보관 프레임 수" value={limit} disabled={busy} onChange={e => { setLimit(Number(e.target.value)); setPrepared(null); setDone(false); }}>{[3, 4, 8, 16].map(n => <option key={n} value={n}>{n}개</option>)}</select></label>
      <p className="text-xs text-muted-foreground">최대 16개 · 프레임당 32 MiB · 전체 128 MiB. 같은 서비스의 원본 소유자 계정에서 복원할 수 있습니다.</p>
      {prepared && <div className="space-y-2 rounded border p-3 text-sm"><strong>{prepared.frame.fieldName} · {prepared.request.frames.length}개 선택</strong><p className="break-words">출력 번호: {prepared.request.frames.map(f => f.outputTimestep).join(', ')}</p><p className="text-xs text-muted-foreground">빠진 출력은 보관되지 않습니다. 연속적인 지속 시간은 이 표본만으로 확정할 수 없습니다.</p></div>}
      {error && <p role="alert" className="break-words text-sm text-destructive">{error}</p>}
      {done && <p role="status" className="text-sm">검증된 아카이브 다운로드를 요청했습니다. VTK 업로드의 ‘보관 결과 복원’에서 다시 열 수 있습니다.</p>}
      <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={busy} onClick={() => void run(false)}>대표 프레임 확인</Button><Button disabled={busy || !prepared} onClick={() => void run(true)}>{busy ? '원본 확인 중…' : 'ZIP 다운로드'}</Button></div>
    </DialogContent></Dialog>;
}
