'use client';

import { useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useRunQualitySessions } from './useRunQualitySessions';
import { getAuthSessionEpoch, subscribeAuthSessionChanged } from '@/lib/authSessionEvents';
import { RunQualitySavedResults } from './RunQualitySavedResults';

interface Props { sessionId: string | null; simulationId: string | null; resultId?: string | null }

/** 뷰어 렌더링 성공 여부와 독립적으로 평가할 세션과 실행을 선택한다. */
export function RunQualitySessionDialog(props: Props) {
  const epoch = useSyncExternalStore(subscribeAuthSessionChanged, getAuthSessionEpoch, getAuthSessionEpoch);
  return <SessionPicker key={epoch} {...props} />;
}

function SessionPicker({ sessionId, simulationId, resultId }: Props) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(sessionId ?? '');
  const [page, setPage] = useState(1);
  const { sessions, error, more, loading, reload } = useRunQualitySessions(open, page);
  const simulation = (selected === sessionId ? simulationId : null) ?? sessions.find(item => item.sessionId === selected)?.linkedSimulationId;
  return <>
    <Button type="button" variant="outline" className="min-h-11" onClick={() => { setSelected(sessionId ?? ''); setPage(1); setOpen(true); }}>품질 평가</Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-1rem)] max-w-2xl overflow-y-auto p-4 sm:p-6">
        <DialogHeader><DialogTitle>평가할 세션·실험 선택</DialogTitle><DialogDescription>현재 세션 또는 다른 세션의 저장된 실행 결과를 선택하세요. 평가 결과와 부족한 자료를 표시합니다.</DialogDescription></DialogHeader>
        <label className="grid min-w-0 gap-2 text-sm">세션
          <select className="min-h-11 w-full min-w-0 rounded border bg-background px-2" value={selected} onChange={event => setSelected(event.target.value)}>
            <option value="">세션 선택</option>
            {sessionId && !sessions.some(item => item.sessionId === sessionId) && <option value={sessionId}>현재 세션</option>}
            {sessions.map(item => <option key={item.sessionId} value={item.sessionId}>{item.title}{item.sessionId === sessionId ? ' · 현재 세션' : ''}</option>)}
          </select>
        </label>
        {loading && <p role="status">세션 조회 중…</p>}
        {error && <p role="alert" className="break-words">{error} <button className="underline" type="button" onClick={reload}>다시 읽기</button></p>}
        {more && <Button variant="outline" disabled={loading} onClick={() => setPage(value => value + 1)}>이전 세션 더 보기</Button>}
        {selected && simulation ? <RunQualitySavedResults key={selected + simulation} sessionId={selected} simulationId={simulation}
          sessionTitle={sessions.find(item => item.sessionId === selected)?.title}
          initialResultId={selected === sessionId ? resultId : null} /> : <p className="text-sm">{selected ? '이 세션에 연결된 실험이 없습니다. 실험 결과가 있는 세션을 선택하세요.' : '평가할 세션을 선택하세요.'}</p>}
      </DialogContent>
    </Dialog>
  </>;
}
