'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { getAuthSessionEpoch, subscribeAuthSessionChanged } from '@/lib/authSessionEvents';
import { listSimulationResults, type ResultDetail, type ResultSummary } from '@/lib/api/results';
import { Button } from '@/components/ui/button';
import { RunQualityDialog } from './RunQualityDialog';

/** A read-only legacy viewer must match the loaded session, linked simulation, and selected owned result. */
export function savedResultViewerJobId(
  sessionId: string | null,
  editableSimulationId: string | null,
  session: { sessionId: string; linkedSimulationId: string | null } | null,
  resultId: string | null,
  summary: ResultSummary | null,
  detail: ResultDetail | null
) {
  if (
    !sessionId ||
    editableSimulationId ||
    session?.sessionId !== sessionId ||
    !session.linkedSimulationId ||
    detail?.simulationId !== session.linkedSimulationId ||
    !resultId ||
    resultId !== detail.resultId ||
    resultId !== summary?.resultId ||
    detail.jobId !== summary.jobId
  )
    return null;
  return detail.jobId;
}

/** Historical result reads need an owned session link, even when the editable parameter snapshot cannot open. */
export function RunQualitySavedResults(props: {
  sessionId: string;
  sessionTitle?: string;
  simulationId: string;
  openResult?: (result: ResultSummary) => void;
  initialResultId?: string | null;
}) {
  const epoch = useSyncExternalStore(subscribeAuthSessionChanged, getAuthSessionEpoch, getAuthSessionEpoch);
  return <SavedResults key={JSON.stringify([epoch, props.sessionId, props.simulationId])} {...props} />;
}

function SavedResults({
  sessionId,
  sessionTitle,
  simulationId,
  openResult,
  initialResultId,
}: {
  sessionId: string;
  sessionTitle?: string;
  simulationId: string;
  openResult?: (result: ResultSummary) => void;
  initialResultId?: string | null;
}) {
  const en = useOptionalLanguage().language === 'en';
  const [rows, setRows] = useState<ResultSummary[]>([]);
  const [selection, setSelection] = useState('');
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    const epoch = getAuthSessionEpoch();
    const valid = () => !controller.signal.aborted && epoch === getAuthSessionEpoch();
    setLoading(true);
    setError('');
    listSimulationResults(simulationId, { sync: false, signal: controller.signal })
      .then((response) => {
        if (!valid()) return;
        setRows(response.items);
        if (initialResultId && response.items.some(item => item.resultId === initialResultId)) setSelection(initialResultId);
        else if (response.items.length === 1) setSelection(response.items[0].resultId);
      })
      .catch((cause) => {
        if (valid())
          setError(
            cause instanceof Error
              ? cause.message
              : en
                ? 'Check the result list.'
                : '결과 목록을 확인해 주세요.'
          );
      })
      .finally(() => {
        if (valid()) setLoading(false);
      });
    return () => controller.abort();
  }, [simulationId, en, retry, initialResultId]);
  const selected = rows.find((r) => r.resultId === selection);
  return (
    <section className="min-w-0 space-y-2 p-2 text-sm">
      <h3 className="font-semibold">{en ? 'Stored simulation results' : '저장된 시뮬레이션 결과'}</h3>
      {loading && <p role="status">{en ? 'Loading results…' : '결과 목록 조회 중…'}</p>}
      {error && (
        <p role="alert">
          {error}{' '}
          <button type="button" className="underline" onClick={() => setRetry((n) => n + 1)}>
            {en ? 'Retry' : '다시 읽기'}
          </button>
        </p>
      )}
      {!loading &&
        !error &&
        (rows.length ? (
          <div className="flex flex-wrap items-center gap-2">
            <label className="grid min-w-0 gap-1">
              {en ? 'Saved run' : '저장된 실행'}
              <select
                aria-label={en ? 'Saved run' : '저장된 실행'}
                className="min-h-10 max-w-full rounded border bg-background px-2"
                value={selection}
                onChange={(e) => setSelection(e.target.value)}
              >
                <option value="">{en ? 'Select result' : '결과 선택'}</option>
                {rows.map((r) => (
                  <option key={r.resultId} value={r.resultId}>
                    {new Date(r.createdAt).toLocaleString()} · {r.resultId.slice(0, 8)}
                  </option>
                ))}
              </select>
            </label>
            {selected && (
              <>
                <RunQualityDialog key={selection} resultId={selection} sessionId={sessionId} sessionTitle={sessionTitle} />
                {openResult && <Button variant="outline" size="sm" onClick={() => openResult(selected)}>
                  {en ? 'Open original fields' : '원본 프레임 열기'}
                </Button>}
              </>
            )}
          </div>
        ) : (
          <p>{en ? 'No stored results in this session.' : '이 세션에 저장된 결과가 없습니다.'}</p>
        ))}
    </section>
  );
}
