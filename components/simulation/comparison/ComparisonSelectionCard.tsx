'use client';

import { useId } from 'react';
import type { SimulationSummary } from '@/lib/api/simulations';
import type { ComparisonSelectionModel } from './useComparisonSelection';

const inputStyle = 'mt-1 h-10 w-full min-w-0 rounded-md border bg-background px-2 text-sm';

/** Displays one execution and only output labels actually returned by its catalog. */
export function ComparisonSelectionCard({ label, model, simulations }: { label: string; model: ComparisonSelectionModel; simulations: SimulationSummary[] }) {
  const id = useId();
  const { selection, results, fields, times } = model;
  return <fieldset className="min-w-0 space-y-3 rounded-lg border p-3">
    <legend className="px-1 font-semibold">시뮬레이션 {label}</legend>
    <label className="block text-sm" htmlFor={`${id}-simulation`}>시뮬레이션
      <select id={`${id}-simulation`} aria-label={`시뮬레이션 ${label} 선택`} className={inputStyle} value={selection.simulationId} onChange={event => model.setSimulation(event.target.value)}>
        <option value="">시뮬레이션 선택</option>
        {selection.simulationId && !simulations.some(item => item.simulationId === selection.simulationId) && <option value={selection.simulationId}>현재 시뮬레이션</option>}
        {simulations.map(item => <option key={item.simulationId} value={item.simulationId}>{item.title}</option>)}
      </select>
    </label>
    <label className="block text-sm">실행 결과
      <select aria-label={`시뮬레이션 ${label} 실행 결과`} className={inputStyle} value={selection.resultId} disabled={!selection.simulationId || results.loading} onChange={event => model.setResult(event.target.value)}>
        <option value="">{results.loading ? '저장 결과 확인 중…' : '실행 결과 선택'}</option>
        {selection.resultId && !results.items.some(item => item.resultId === selection.resultId) && <option value={selection.resultId}>현재 결과 · {selection.resultId.slice(0, 8)}</option>}
        {results.items.map(item => <option key={item.resultId} value={item.resultId}>{item.createdAt.slice(0, 16).replace('T', ' ')} · {item.jobId.slice(0, 8)} · {item.status}</option>)}
      </select>
    </label>
    {!!selection.simulationId && !results.loading && !results.error && results.items.length === 0 && <p className="text-sm text-muted-foreground">이 시뮬레이션에 저장된 실행 결과가 아직 없습니다.</p>}
    <label className="block text-sm">출력 필드
      <select aria-label={`시뮬레이션 ${label} 출력 필드`} className={inputStyle} value={selection.field} disabled={!selection.resultId || fields.loading} onChange={event => model.setField(event.target.value)}>
        <option value="">{fields.loading ? '필드 확인 중…' : '필드 선택'}</option>
        {selection.field && !fields.items.includes(selection.field) && <option value={selection.field}>{selection.field} · 현재 선택</option>}
        {Array.from(new Set(fields.items)).map(field => <option key={field} value={field}>{field}</option>)}
      </select>
    </label>
    {fields.next !== null && <button type="button" className="text-sm underline" onClick={() => void fields.loadMore()} disabled={fields.loading}>필드 더 보기</button>}
    <label className="block text-sm">출력 번호
      <select aria-label={`시뮬레이션 ${label} 출력 번호`} className={inputStyle} value={selection.timestep ?? ''} disabled={!selection.field || times.loading} onChange={event => model.setTime(event.target.value === '' ? null : Number(event.target.value))}>
        <option value="">{times.loading ? '저장 시점 확인 중…' : '출력 번호 선택'}</option>
        {selection.timestep !== null && !times.items.some(item => item.timestep === selection.timestep) && <option value={selection.timestep}>{selection.timestep} · 현재 선택</option>}
        {Array.from(new Set(times.items.map(item => item.timestep))).map(timestep => <option key={timestep} value={timestep}>{timestep}</option>)}
      </select>
    </label>
    {times.next !== null && <button type="button" className="text-sm underline" onClick={() => void times.loadMore()} disabled={times.loading}>시점 더 보기</button>}
    <details className="text-sm"><summary className="cursor-pointer">배열 선택 · {selection.association} / {selection.component}</summary>
      <p className="my-2 text-xs text-muted-foreground">기본 선택은 점 데이터의 단일 성분입니다. 실제 원본과 다르면 아래에서 선택해 주세요.</p>
      <label>연결 위치<select aria-label={`시뮬레이션 ${label} 연결 위치`} className={inputStyle} value={selection.association} onChange={event => model.setAssociation(event.target.value as 'point' | 'cell')}><option value="point">점 (point)</option><option value="cell">셀 (cell)</option></select></label>
      <label>성분<select aria-label={`시뮬레이션 ${label} 성분`} className={inputStyle} value={String(selection.component)} onChange={event => model.setComponent(['scalar', 'magnitude'].includes(event.target.value) ? event.target.value as 'scalar' | 'magnitude' : Number(event.target.value))}>
        <option value="scalar">단일 성분 (scalar)</option><option value="magnitude">벡터 크기</option>{Array.from({ length: 9 }, (_, index) => <option key={index} value={index}>성분 {index}</option>)}
      </select></label>
    </details>
    {[results, fields, times].map((catalog, index) => catalog.error && <p role="alert" key={index} className="break-words text-sm text-destructive">{catalog.error} <button type="button" className="underline" onClick={() => void catalog.load()}>다시 확인</button></p>)}
  </fieldset>;
}
