'use client';

import Link from 'next/link';
import Image from 'next/image';
import { Archive, ArrowLeft, Download, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { SavedExperiment } from '@/lib/api/experiments';
import { useExperimentBoard } from './useExperimentBoard';

const statuses: Record<SavedExperiment['status'], string> = { queued: '저장 대기', saving: 'NAS 저장 중', completed: '저장 완료', failed: '저장 실패' };
const size = (bytes: number) => bytes < 1024 ** 2 ? `${(bytes / 1024).toFixed(1)} KiB` : bytes < 1024 ** 3 ? `${(bytes / 1024 ** 2).toFixed(1)} MiB` : `${(bytes / 1024 ** 3).toFixed(2)} GiB`;

/** 좁은 화면에서도 같은 원본 정보와 다운로드를 제공하는 공동 게시판이다. */
export function ExperimentBoardPage({ embedded = false, initialSaveId }: { embedded?: boolean; initialSaveId?: string | null }) {
  const board = useExperimentBoard(initialSaveId);
  const item = board.detail;
  const input = item?.source?.execution?.inputSnapshot;
  const Container = embedded ? 'div' : 'main';
  return <Container className={embedded ? 'min-w-0 w-full' : 'mx-auto min-h-[80vh] w-full max-w-6xl px-4 pb-16 pt-28 sm:px-6'}>
    <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <div>{!embedded && <h1 className="flex items-center gap-2 text-2xl font-semibold"><Archive aria-hidden="true" />실험 게시판</h1>}
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">NAS에 보관한 실험을 함께 확인합니다. 로그인한 모든 사용자가 저장된 결과와 입력 파라미터를 열람할 수 있습니다.</p></div>
      <Button variant="outline" disabled={board.loading} onClick={() => void board.reload()}><RefreshCw className="mr-2 h-4 w-4" aria-hidden="true" />새로고침</Button>
    </header>
    {board.error && <p role="alert" className="mb-4 rounded-lg border border-destructive p-3 text-sm text-destructive">{board.error}</p>}
    {board.selectedId ? <section className="min-w-0 space-y-5">
      <Button variant="ghost" onClick={() => board.select(null)}><ArrowLeft className="mr-2 h-4 w-4" />목록으로</Button>
      {!item ? <p role="status">실험 정보를 불러오는 중입니다…</p> : <>
        <div className="rounded-xl border p-4 sm:p-6"><div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0"><h2 className="break-words text-xl font-semibold">{item.title}</h2><p className="mt-2 text-sm text-muted-foreground">{item.authorName} · {new Date(item.createdAt).toLocaleString('ko-KR')}</p></div>
          <span className="rounded-full bg-muted px-3 py-1 text-sm" role="status">{statuses[item.status]}</span></div>
          {item.status === 'saving' && <p className="mt-4 text-sm" role="status">출력 {item.completedFrames} / {item.totalFrames}개 · {size(item.savedBytes)} 전송</p>}
          {item.status === 'queued' && <p className="mt-4 text-sm">서버에서 순서대로 저장합니다. 이 페이지를 닫아도 계속됩니다.</p>}
          {item.errorMessage && <p className="mt-4 text-sm text-destructive">{item.errorMessage}</p>}
          {item.canRetry && <Button className="mt-4" disabled={board.busy} onClick={() => void board.action('retry')}>저장 다시 시도</Button>}
          {item.status === 'completed' && <div className="mt-4 flex flex-wrap items-center gap-3">
            {board.ticket ? <form action={board.ticket.action} method="post" target="_blank" rel="noreferrer">
              <input type="hidden" name="token" value={board.ticket.token} /><Button type="submit"><Download className="mr-2 h-4 w-4" />ZIP 다운로드 시작</Button>
            </form> : <Button disabled={board.busy} onClick={() => void board.action('download')}><Download className="mr-2 h-4 w-4" />전체 파일 다운로드 준비</Button>}
            <span className="text-sm text-muted-foreground">{size(item.files?.find(file => file.name === 'experiment.zip')?.size ?? item.savedBytes)}</span>
          </div>}
        </div>
        <div className="grid min-w-0 gap-5 lg:grid-cols-2">
          <section className="min-w-0 rounded-xl border p-4"><h3 className="mb-3 font-semibold">저장한 화면</h3>
            {board.screenshot ? <Image unoptimized width={1600} height={1200} src={board.screenshot} alt={`${item.title}의 저장된 시각화 화면`} className="h-auto max-h-[60vh] w-full rounded object-contain" /> : <p className="text-sm text-muted-foreground">{board.imageError ?? (item.status === 'completed' ? '화면을 불러오는 중입니다…' : 'NAS 저장이 완료되면 표시됩니다.')}</p>}
            <p className="mt-3 text-xs text-muted-foreground">저장 버튼을 누른 당시의 화면입니다. 전체 결과와 뷰어 설정은 ZIP에 함께 보관됩니다.</p>
          </section>
          <section className="min-w-0 rounded-xl border p-4"><h3 className="mb-3 font-semibold">실행 당시 파라미터</h3>
            {!input || input.source === 'unavailable' ? <p className="text-sm text-muted-foreground">이 실행에 기록된 입력 스냅샷이 없습니다.</p> : <>
              <dl className="mb-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">{Object.entries(input.metadata).filter(([, value]) => value !== null).map(([key, value]) => <div key={key} className="contents"><dt className="text-muted-foreground">{key}</dt><dd className="break-all">{String(value)}</dd></div>)}</dl>
              <div className="max-h-96 overflow-auto"><table className="w-full text-left text-sm"><caption className="sr-only">저장된 실행 파라미터 값</caption><thead><tr><th className="border-b p-2">파라미터</th><th className="border-b p-2">값</th></tr></thead><tbody>
                {Object.entries(input.parameters).map(([key, value]) => <tr key={key}><th scope="row" className="break-all border-b p-2 font-normal">{key}</th><td className="break-all border-b p-2">{String(value ?? '기록 없음')}</td></tr>)}
              </tbody></table></div>
              {input.ambiguousInputNames.length > 0 && <p className="mt-3 text-sm">중복 또는 형식 확인이 필요한 입력: {input.ambiguousInputNames.join(', ')}</p>}
            </>}
          </section>
        </div>
        <details className="min-w-0 rounded-xl border p-4"><summary className="cursor-pointer font-semibold">뷰어 설정과 실행 정보</summary>
          <dl className="my-4 space-y-1 break-all text-sm"><div>실험: {item.simulationId}</div><div>실행: {item.jobId}</div><div>결과: {item.resultId}</div></dl>
          <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-all rounded bg-muted p-3 text-xs">{JSON.stringify(item.viewer, null, 2)}</pre>
        </details>
      </>}
    </section> : <>
      {board.loading && !board.list && <p role="status">저장한 실험을 불러오는 중입니다…</p>}
      {board.list?.total === 0 && <div className="rounded-xl border border-dashed p-8 text-center"><p>아직 저장한 실험이 없습니다.</p><p className="mt-2 text-sm text-muted-foreground">결과 뷰어의 ‘실험 저장’ 버튼으로 전체 실행을 보관하세요.</p>{!embedded && <Button asChild variant="outline" className="mt-4"><Link href="/simulation2">실험 화면으로</Link></Button>}</div>}
      <ul className="grid min-w-0 gap-3 sm:grid-cols-2">{board.list?.items.map(experiment => <li key={experiment.saveId}>
        <button type="button" onClick={() => board.select(experiment.saveId)} className="h-full w-full rounded-xl border p-4 text-left transition-colors hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">
          <span className="text-xs text-muted-foreground">{statuses[experiment.status]}</span><h2 className="mt-2 break-words font-semibold">{experiment.title}</h2>
          <p className="mt-3 break-words text-sm text-muted-foreground">{experiment.authorName} · {new Date(experiment.createdAt).toLocaleDateString('ko-KR')}</p>
          {experiment.status === 'saving' && <p className="mt-2 text-xs">출력 {experiment.completedFrames}/{experiment.totalFrames}개</p>}
        </button></li>)}</ul>
      {board.list && board.list.total > 20 && <nav aria-label="실험 게시판 페이지" className="mt-6 flex justify-center gap-4"><Button variant="outline" disabled={board.page === 1 || board.loading} onClick={() => board.setPage(board.page - 1)}>이전</Button><span className="self-center">{board.page} / {Math.ceil(board.list.total / 20)}</span><Button variant="outline" disabled={board.page * 20 >= board.list.total || board.loading} onClick={() => board.setPage(board.page + 1)}>다음</Button></nav>}
    </>}
  </Container>;
}
