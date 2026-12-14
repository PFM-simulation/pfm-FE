'use client';

import { useState } from 'react';
import { readRecordedSolverVersion } from './experimentCodeVersion';

/** PC·모바일 공용 파일 선택으로 실행 당시 버전을 읽고 작성자가 적용할 내용을 확인한다. */
export function ExperimentCodeVersionImport({ disabled, onApply }: {
  disabled: boolean;
  onApply: (value: string) => void;
}) {
  const [candidate, setCandidate] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [reading, setReading] = useState(false);
  return <div className="min-w-0 space-y-2">
    <label className="inline-flex min-h-10 cursor-pointer items-center rounded-md border bg-white px-3 text-sm focus-within:ring-2">
      코드 버전 파일에서 가져오기
      <input type="file" accept=".txt,.json" className="sr-only" aria-label="코드 버전 파일에서 가져오기"
        disabled={disabled || reading} onChange={async event => {
          const files = Array.from(event.target.files ?? []); event.target.value = '';
          if (!files.length) return;
          setReading(true); setCandidate(null); setError('');
          try {
            const value = await readRecordedSolverVersion(files);
            if (!value) throw new Error('지원하는 Solver 버전 파일을 선택해 주세요.');
            setCandidate(value);
          } catch (failure) { setError(failure instanceof Error ? failure.message : '버전 파일을 읽지 못했습니다.'); }
          finally { setReading(false); }
        }} />
    </label>
    <p className="text-xs text-slate-600">해당 실행의 repo_version.txt, build_manifest.json 또는 simulation_metadata.json을 선택하세요. 파일에 버전이 없으면 실행 당시 버전을 직접 기록해 주세요.</p>
    {reading && <p role="status" className="text-sm">버전 파일을 읽는 중…</p>}
    {candidate && <div className="min-w-0 space-y-2 rounded-md bg-slate-50 p-2">
      <pre className="whitespace-pre-wrap break-all text-xs">{candidate}</pre>
      <button type="button" disabled={disabled} className="min-h-10 rounded-md bg-blue-700 px-3 text-sm text-white"
        onClick={() => { onApply(candidate); setCandidate(null); }}>확인한 코드 버전 적용</button>
    </div>}
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
  </div>;
}
