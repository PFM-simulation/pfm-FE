'use client';

interface JobRefreshNoticeProps {
  lastSuccessAt: number | null;
  isRefreshing: boolean;
  error: string | null;
  retryReady: boolean;
  onRetry: () => void;
}

/** Shared desktop/mobile presentation; the monitor owns timing and retry decisions. */
export function JobRefreshNotice({ lastSuccessAt, isRefreshing, error, retryReady, onRetry }: JobRefreshNoticeProps) {
  if (!error) return null;
  return <div role="status" className="flex min-w-0 flex-wrap items-center gap-2 border-t px-3 py-2 text-xs">
    <div className="min-w-0 flex-1 break-words">
      <p>{error}</p>
      <p className="text-muted-foreground">{lastSuccessAt
        ? `마지막 상태 확인: ${new Date(lastSuccessAt).toLocaleTimeString()}`
        : '아직 상태 조회에 성공하지 못했습니다.'}</p>
      {!retryReady && !isRefreshing && <p>재요청 대기 중입니다. 잠시 후 다시 시도해 주세요.</p>}
    </div>
    <button type="button" onClick={onRetry} disabled={!retryReady}
      className="min-h-11 shrink-0 rounded border px-3 disabled:opacity-50">
      {isRefreshing ? '갱신 중…' : '상태 다시 확인'}
    </button>
  </div>;
}
