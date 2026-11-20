'use client';
import { useRef } from 'react';
import { Button } from '@/components/ui/button';
import type { ImportedResultNavigation } from '../workbench/useResultImport';
import { useResultArchiveRestore } from './useResultArchiveRestore';

export function ResultArchiveRestore({ onImported }: { onImported?: (value: ImportedResultNavigation) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const state = useResultArchiveRestore(onImported);
  return <section aria-label="보관 결과 복원" className="space-y-2 border-b bg-muted/30 p-3 text-sm">
    <div className="flex flex-wrap items-center gap-2"><strong>보관 결과 복원</strong><Button variant="outline" size="sm" className="min-h-11" disabled={state.busy} onClick={() => input.current?.click()}>보관 ZIP 선택</Button><Button size="sm" className="min-h-11" disabled={!state.file || state.busy || (!!state.error && !state.file.size)} onClick={() => void state.restore()}>{state.busy ? '복원 중…' : state.saved ? '복원 결과 열기' : '새 세션으로 복원'}</Button></div>
    <input hidden type="file" accept=".zip,application/zip" aria-label="보관 ZIP 파일" ref={input} onChange={e => { state.select(e.target.files?.[0] ?? null); e.target.value = ''; }} />
    <p className="break-all text-xs text-muted-foreground">{state.file?.name ?? '서비스에서 내려받은 대표 결과 ZIP을 선택하세요.'} 원본 소유자만 복원할 수 있으며 시뮬레이션을 실행하지 않습니다.</p>
    {state.error && <p role="alert" className="break-words text-destructive">{state.error}</p>}
  </section>;
}
