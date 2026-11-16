'use client';

import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { isResearchDraftReviewRequest, type ResearchDraftReviewRequest } from '@/lib/api/researchDraftReview';

/** Range and pressure are explicit review choices, not values attributed to an imported paper. */
export function ResearchDraftReviewControls({ messageId, snapshot, blocked, onReview }: {
  messageId: string; snapshot: string; blocked: boolean; onReview: (request: ResearchDraftReviewRequest) => Promise<void>;
}) {
  const { language } = useOptionalLanguage(); const ko = language === 'ko'; const id = useId();
  const [minimum, setMinimum] = useState('400'), [maximum, setMaximum] = useState('1200');
  const [points, setPoints] = useState('41'), [pressure, setPressure] = useState('101325');
  const [sending, setSending] = useState(false), [error, setError] = useState(false);
  const request = { messageId, parameterSnapshotSha256: snapshot, temperatureMinK: Number(minimum), temperatureMaxK: Number(maximum), temperaturePoints: Number(points), pressurePa: Number(pressure) };
  const valid = isResearchDraftReviewRequest(request);
  return <details className="rounded border p-2" data-testid="research-draft-review-controls">
    <summary className="min-h-9 cursor-pointer font-medium">{ko ? '이 초안의 상분율 검토' : 'Review phase fractions for this draft'}</summary>
    <p className="my-2">{ko ? '선택한 답변의 원본 조성과 TDB로 평형 몰 상분율을 계산합니다. 현재 저장 입력과는 별도로 검토합니다.' : 'Calculate equilibrium molar phase fractions using this answer’s original composition and TDB, separately from the current saved input.'}</p>
    <p className="my-2 text-muted-foreground">{ko ? '아래 온도 범위·계산점 수·압력은 검토용 기본값입니다. 문헌에서 추출한 값이 아니며 수정할 수 있습니다.' : 'The range, point count and pressure below are editable review defaults, not values extracted from the paper.'}</p>
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {[[`${id}-min`, ko ? '최저 온도 (K)' : 'Minimum (K)', minimum, setMinimum], [`${id}-max`, ko ? '최고 온도 (K)' : 'Maximum (K)', maximum, setMaximum], [`${id}-points`, ko ? '계산점 수 (2–121)' : 'Points (2–121)', points, setPoints], [`${id}-pressure`, ko ? '가정 압력 (Pa)' : 'Assumed pressure (Pa)', pressure, setPressure]].map(([inputId, label, value, setter]) => <label key={String(inputId)} htmlFor={String(inputId)} className="space-y-1"><span>{String(label)}</span><Input id={String(inputId)} type="number" className="min-h-11" value={String(value)} disabled={blocked || sending} onChange={event => (setter as (value: string) => void)(event.target.value)} /></label>)}
    </div>
    {!valid && <p role="alert" className="my-2">{ko ? '양수 온도 범위(최대 20000 K), 2–121개 계산점, 양수 압력을 입력해 주세요.' : 'Enter an increasing positive range up to 20000 K, 2–121 points, and positive pressure.'}</p>}
    {error && <p role="alert">{ko ? '요청 상태를 확인한 뒤 다시 검토해 주세요.' : 'Check the request status before requesting another review.'}</p>}
    <Button type="button" className="relative mt-2 min-h-11 w-full whitespace-normal text-xs" disabled={blocked || sending || !valid} onClick={async () => {
      if (blocked || sending || !valid) return;
      setSending(true); setError(false);
      try { await onReview(request); } catch { setError(true); } finally { setSending(false); }
    }}>{sending ? (ko ? '검토 요청 중…' : 'Requesting review…') : (ko ? '원본 초안으로 상분율 검토 요청' : 'Request phase-fraction review of this draft')}</Button>
  </details>;
}
