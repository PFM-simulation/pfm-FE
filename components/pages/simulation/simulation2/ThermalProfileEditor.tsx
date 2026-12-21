import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  asRows, MAX_POINTS, readChatProfile, readRows, readThermalCsv, toThermalCsv,
  type ThermalProfile, type ThermalRow,
} from '@/lib/thermalProfile';

interface Props {
  value?: ThermalProfile | null;
  parameters: { inputName: string; value: string | null }[];
  defaults?: Map<string, string | null> | null;
  disabled: boolean;
  chatText?: string;
  ko: boolean;
  onChange: (value: ThermalProfile | null) => void;
}

function Curve({ points }: { points: ThermalProfile }) {
  const temps = points.map(p => p[1]);
  const low = Math.min(...temps);
  const high = Math.max(...temps);
  const end = points[points.length - 1][0];
  const coords = points.map(([t, k]) => [
    8 + t / end * 384, high === low ? 52 : 94 - (k - low) / (high - low) * 84,
  ]);
  return (
    <figure className="rounded-lg border bg-slate-50 px-3 py-2 text-xs text-slate-700">
      <figcaption className="flex justify-between font-medium tabular-nums">
        <span>{low === high ? high : low + ' – ' + high} K</span><span>0 – {end} s</span>
      </figcaption>
      <svg viewBox="0 0 400 104" role="img" aria-label="T (K) / t (s)" className="w-full">
        {[10, 52, 94].map(y => <path key={y} d={'M8 ' + y + ' H392'} stroke="#cbd5e1" strokeDasharray="4 4" />)}
        <polyline points={coords.map(p => p.join(',')).join(' ')} fill="none" stroke="#07539a" strokeWidth="2.5" />
        {coords.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="3" fill="#07539a">
          <title>{points[i][0]} s · {points[i][1]} K</title>
        </circle>)}
      </svg>
    </figure>
  );
}

/** Keep draft rows in the modal until the user commits the whole table to the editor. */
export function ThermalProfileEditor({ value, parameters, defaults, disabled, chatText, ko, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<ThermalRow[]>([]);
  const [error, setError] = useState('');
  const [reading, setReading] = useState(false);
  const chat = readChatProfile(chatText ?? '');
  const field = (key: string) => (parameters.find(row => row.inputName === key)?.value ?? defaults?.get(key) ?? '').trim();
  const low = Number(field('ITMIN').replace(/[dD]/, 'e') || 0);
  const high = Number(field('ITMAX').replace(/[dD]/, 'e') || 10000);
  const points = readRows(rows);
  const conflict = !['', 'NOTGIVEN'].includes(field('TEMP_PROFILE_FILE').replace(/['"]/g, '').toUpperCase());
  const outside = points?.some(([, k]) => !(low < k && k <= high));
  const warning = conflict ? (ko ? '외부 온도 파일을 먼저 해제해 주세요.' : 'Clear the external temperature file first.')
    : outside ? (ko ? '허용 온도 ' : 'Allowed temperatures ') + low + ' < T ≤ ' + high + ' K'
      : !points ? (ko ? '종료 시각은 이전보다 0.000001초 이상 늦게, 온도는 양수로 입력해 주세요.' : 'Enter positive temperatures and increase time by at least 0.000001 s per row.') : '';
  const update = (next: ThermalRow[]) => { setRows(next); setError(''); };
  const change = (i: number, col: number, text: string) => {
    const next = rows.slice();
    next[i] = [...rows[i]];
    next[i][col] = text;
    update(next);
  };
  const load = async (file: File) => {
    setReading(true);
    try {
      const result = file.size <= 32768 && readThermalCsv(await file.text());
      if (!result) throw new Error();
      update(asRows(result));
    } catch {
      setError(ko ? 'CSV의 time,temp 헤더, 0초 시작, 시간 순서와 온도를 확인해 주세요. 기존 표를 유지했습니다.'
        : 'Check the time,temp header, zero start, increasing seconds and temperatures. The table is unchanged.');
    } finally { setReading(false); }
  };
  const title = ko ? '열처리 구간' : 'Heat treatment';
  return (
    <div className="min-w-0 space-y-2 border-t pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-semibold">{title}</span>
        <Button type="button" variant="outline" disabled={disabled} onClick={() => {
          update(value ? asRows(value) : [['0', field('TSTART').replace(/[dD]/, 'e')], ['', '']]);
          setOpen(true);
        }}>{value ? (ko ? '구간 편집' : 'Edit stages') : (ko ? '구간 설정' : 'Set stages')}</Button>
      </div>
      <p className="text-xs leading-5 text-slate-600">
        {value ? (value.length - 1) + (ko ? '구간 · ' : ' stages · ') + value[value.length - 1][0] + ' s · '
          + value[0][1] + ' → ' + value[value.length - 1][1] + ' K'
          : disabled ? (ko ? '입력 템플릿을 먼저 선택해 주세요.' : 'Select an input template first.')
            : (ko ? '가열 · 유지 · 냉각을 직접 지정하거나 CSV를 불러옵니다.' : 'Enter heating, holding and cooling stages or import CSV.')}
      </p>
      {value && <Curve points={value} />}
      <Dialog open={open} onOpenChange={next => { if (!reading) setOpen(next); }}>
        <DialogContent className="max-h-[90dvh] w-[calc(100%-1rem)] max-w-xl gap-3 overflow-y-auto p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>
              {ko ? '시작은 0초입니다. 누적 종료 시각과 목표 온도를 입력하세요. 같은 온도를 입력하면 유지합니다.'
                : 'Start at 0 s. Enter cumulative end times and target temperatures. Repeat a temperature to hold it.'}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label className="cursor-pointer rounded-md border px-3 py-2 font-medium focus-within:ring-2">
              {ko ? 'CSV 가져오기' : 'Import CSV'}
              <input type="file" className="sr-only" accept=".csv,text/csv" disabled={reading}
                onChange={e => { const file = e.currentTarget.files?.[0]; e.currentTarget.value = ''; if (file) void load(file); }} />
            </label>
            {points && <a className="px-1 text-blue-800 underline" download="thermal-profile.csv"
              href={'data:text/csv;charset=utf-8,' + encodeURIComponent(toThermalCsv(points))}>{ko ? 'CSV 저장' : 'Export CSV'}</a>}
            {chat && <Button type="button" variant="outline" size="sm" disabled={reading} onClick={() => update(asRows(chat))}>
              {ko ? '최근 채팅 온도표 가져오기' : 'Use latest chat temperatures'}</Button>}
            <span className="text-slate-500">time,temp (s, K)</span>
          </div>
          <fieldset disabled={disabled || reading} className="min-w-0 space-y-2">
            <div className="grid grid-cols-[3.5rem_1fr_1fr_2.25rem] items-center gap-2 text-xs font-medium">
              <span>{ko ? '구간' : 'Stage'}</span><span>{ko ? '종료 (s)' : 'End (s)'}</span><span>{ko ? '온도 (K)' : 'Temp (K)'}</span>
            </div>
            {rows.map(([t, k], i) => {
              const delta = i > 0 && k && rows[i - 1][1] ? Number(k) - Number(rows[i - 1][1]) : NaN;
              const duration = i && t && rows[i - 1][0] ? Number(t) - Number(rows[i - 1][0]) : 0;
              const stage = i === 0 ? (ko ? '시작' : 'Start') : !Number.isFinite(delta) ? '–' : delta > 0
                ? (ko ? '가열' : 'Heat') : delta < 0 ? (ko ? '냉각' : 'Cool') : (ko ? '유지' : 'Hold');
              return <div key={i} className="grid grid-cols-[3.5rem_minmax(0,1fr)_minmax(0,1fr)_2.25rem] items-center gap-2">
                <span className="break-words text-xs font-medium">{stage}
                  {duration > 0 && <small className="block text-slate-500">{Number(duration.toPrecision(7))} s</small>}</span>
                <Input className="min-w-0 px-2 text-base sm:text-sm" aria-label={(ko ? '종료 시각 ' : 'End time ') + i}
                  inputMode="decimal" value={t} disabled={i === 0} onChange={e => change(i, 0, e.target.value)} />
                <Input className="min-w-0 px-2 text-base sm:text-sm" aria-label={(ko ? '온도 ' : 'Temperature ') + i}
                  inputMode="decimal" value={k} onChange={e => change(i, 1, e.target.value)} />
                {i > 0 && <Button type="button" variant="ghost" size="icon" aria-label={(ko ? '구간 삭제 ' : 'Delete stage ') + i}
                  disabled={rows.length === 2} onClick={() => update(rows.filter((_, n) => n !== i))}>×</Button>}
              </div>;
            })}
            <Button type="button" variant="outline" className="w-full" disabled={rows.length >= MAX_POINTS}
              onClick={() => update([...rows, ['', '']])}>{ko ? '+ 구간 추가' : '+ Add stage'}</Button>
          </fieldset>
          {points && <Curve points={points} />}
          {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
          {warning && <p role="status" className="text-xs text-amber-800">{warning}</p>}
          <p className="text-xs leading-5 text-slate-600">{ko
            ? '온도표가 시작 온도와 냉각 속도보다 우선합니다. 온도구배는 0, 잠열은 꺼짐, 종료 기준은 마지막 시각입니다. 반영 후 파라미터를 저장하세요.'
            : 'The schedule overrides start temperature and cooling rate. Gradient is zero, latent heat is off, and the last time sets the end. Save parameters after applying.'}</p>
          <div className="flex flex-wrap justify-end gap-2">
            {value && <Button type="button" className="mr-auto" variant="outline" disabled={disabled || reading}
              onClick={() => { onChange(null); setOpen(false); }}>{ko ? '구간 해제' : 'Clear stages'}</Button>}
            <Button type="button" variant="ghost" disabled={reading} onClick={() => setOpen(false)}>{ko ? '취소' : 'Cancel'}</Button>
            <Button type="button" disabled={disabled || reading || !!warning || !!error} onClick={() => {
              if (points && !warning) { onChange(points); setOpen(false); }
            }}>{ko ? '구간 반영' : 'Apply stages'}</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
