'use client';

import { useState } from 'react';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import { safeLiteratureUrl, type ComparisonImageUpload, type LiteratureImageSource } from '@/lib/api/literatureComparison';
import { readLiteraturePng } from './comparisonImageCapture';

/** User-supplied attribution stays with the immutable original; it is not a scientific endorsement. */
export function LiteratureImageUpload({ disabled, upload }: {
  disabled: boolean;
  upload: (prepare: (signal: AbortSignal) => Promise<ComparisonImageUpload>) => Promise<void>;
}) {
  const { language } = useOptionalLanguage();
  const english = language === 'en';
  const [file, setFile] = useState<File | null>(null);
  const [fields, setFields] = useState({ title: '', url: '', doi: '', figure: '', conditions: '', length: '', pixels: '', unit: 'mm' });
  const setField = (name: keyof typeof fields, value: string) => setFields(previous => ({ ...previous, [name]: value }));
  const validUrl = !fields.url.trim() || safeLiteratureUrl(fields.url.trim());
  const validScale = fields.length.trim() === '' ? fields.pixels.trim() === ''
    : Number.isFinite(Number(fields.length)) && Number(fields.length) > 0
      && (!fields.pixels.trim() || Number.isFinite(Number(fields.pixels)) && Number(fields.pixels) > 0);

  const submit = () => {
    if (!file || !fields.title.trim() || !validUrl || !validScale) return;
    const source: LiteratureImageSource = { title: fields.title.trim() };
    for (const name of ['url', 'doi', 'figure', 'conditions'] as const) {
      if (fields[name].trim()) source[name] = fields[name].trim();
    }
    if (fields.length.trim()) source.scaleBar = {
      length: Number(fields.length), unit: fields.unit as 'm' | 'mm' | 'um' | 'nm',
      ...(fields.pixels.trim() ? { pixels: Number(fields.pixels) } : {}),
    };
    void upload(async signal => ({ kind: 'literature', imageDataUrl: await readLiteraturePng(file, signal), source }));
  };

  const labels = english
    ? { title: 'Source title', url: 'Source URL (optional)', doi: 'DOI (optional)', figure: 'Figure / panel (optional)', conditions: 'Reported material and conditions (optional)' }
    : { title: '출처 제목', url: '출처 URL (선택)', doi: 'DOI (선택)', figure: '그림 / 패널 번호 (선택)', conditions: '문헌의 재료·공정 조건 (선택)' };

  return <details className="rounded-lg border p-3 text-sm">
    <summary className="cursor-pointer font-medium">{english ? 'Upload literature image and source' : '문헌 이미지와 출처 가져오기'}</summary>
    <form className="mt-3" onSubmit={event => { event.preventDefault(); submit(); }}>
      <fieldset disabled={disabled} className="min-w-0 space-y-3">
        <label className="block">{english ? 'Original PNG' : '원본 PNG'}
          <input type="file" accept="image/png" className="mt-1 block w-full min-w-0 text-xs" onChange={event => setFile(event.target.files?.[0] ?? null)} />
        </label>
        <p className="text-xs text-muted-foreground">{english ? 'PNG only · up to 1 MiB · 1600 × 1200 px. Original bytes are preserved. Source links are saved, not downloaded.' : 'PNG · 최대 1 MiB · 1600 × 1200 px. 업로드한 원본을 보존합니다. 출처 링크는 기록하며 자동 다운로드하지 않습니다.'}</p>
        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          {(['title', 'url', 'doi', 'figure'] as const).map(name => <label key={name} className="min-w-0 text-xs">{labels[name]}
            <input value={fields[name]} onChange={event => setField(name, event.target.value)} required={name === 'title'} maxLength={{ title: 500, url: 2048, doi: 255, figure: 200 }[name]}
              className="mt-1 h-10 w-full min-w-0 rounded border px-2" />
          </label>)}
        </div>
        <label className="block text-xs">{labels.conditions}<textarea value={fields.conditions} onChange={event => setField('conditions', event.target.value)} maxLength={2000} rows={2} className="mt-1 block w-full rounded border p-2" /></label>
        <div className="grid min-w-0 gap-3 sm:grid-cols-3">
          <label className="min-w-0 text-xs">{english ? 'Stated scale-bar length (optional)' : '표기된 축척 막대 길이 (선택)'}<input type="number" min="0" step="any" value={fields.length} onChange={event => setField('length', event.target.value)} className="mt-1 h-10 w-full rounded border px-2" /></label>
          <label className="min-w-0 text-xs">{english ? 'Scale unit' : '축척 단위'}<select value={fields.unit} onChange={event => setField('unit', event.target.value)} className="mt-1 h-10 w-full rounded border px-2">{['m', 'mm', 'um', 'nm'].map(unit => <option key={unit} value={unit}>{unit === 'um' ? 'µm' : unit}</option>)}</select></label>
          <label className="min-w-0 text-xs">{english ? 'Scale-bar pixels (optional)' : '축척 막대 픽셀 길이 (선택)'}<input type="number" min="0" step="any" value={fields.pixels} onChange={event => setField('pixels', event.target.value)} className="mt-1 h-10 w-full rounded border px-2" /></label>
        </div>
        {!validUrl && <p role="alert">{english ? 'Enter an HTTP or HTTPS source URL without embedded credentials.' : '사용자 인증 정보가 없는 HTTP 또는 HTTPS 출처 주소를 입력하세요.'}</p>}
        {!validScale && <p role="alert">{english ? 'Enter a positive scale length before its optional pixel length.' : '축척 막대의 길이를 양수로 입력한 뒤 픽셀 길이를 기록하세요.'}</p>}
        <Button type="submit" disabled={!file || !fields.title.trim() || !validUrl || !validScale}>{english ? 'Store original and source' : '원본과 출처 저장'}</Button>
      </fieldset>
    </form>
  </details>;
}
