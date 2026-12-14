'use client';

import { useEffect, useRef, useState } from 'react';
import { FolderOpen, Upload } from 'lucide-react';
import type { FeedbackForm } from '@/lib/api/feedbackForms';
import { useExperimentFilePicker } from './useExperimentFilePicker';
import type { useFeedbackEditor } from './useFeedbackEditor';

type Props = { form: FeedbackForm; editor: ReturnType<typeof useFeedbackEditor> };

/** A file added in the explorer is a regular experiment draft with the same seven sections. */
export function ExperimentFilePicker({ form, editor }: Props) {
  const { fields, selected, error, count, add, select } = useExperimentFilePicker(form, editor);
  const [hasFolderPicker, setHasFolderPicker] = useState(false);
  const folder = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const input = folder.current;
    if (input && 'webkitdirectory' in input) {
      input.webkitdirectory = true;
      setHasFolderPicker(true);
    }
  }, []);

  const pick = (input: HTMLInputElement) => {
    const files = Array.from(input.files ?? []);
    input.value = '';
    void add(files);
  };

  return <div className="space-y-3 rounded-xl border border-dashed border-blue-300 bg-blue-50/50 p-3"
    onDragOver={event => event.preventDefault()}
    onDrop={event => { event.preventDefault(); void add(Array.from(event.dataTransfer.files)); }}>
    <label className="flex flex-wrap items-center gap-3 text-sm font-semibold">저장할 항목
      <select className="min-h-10 rounded-md border bg-white px-2" value={selected}
        onChange={event => select(event.target.value)}>
        {fields.map(field => <option key={field.id} value={field.id}>{field.name}</option>)}
      </select>
    </label>
    <p className="text-sm text-slate-600">파일을 끌어 놓거나 선택하세요. 선택한 파일은 한 실험의 같은 항목에 첨부됩니다.</p>
    <div className="flex flex-wrap gap-2 text-sm">
      <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-md bg-blue-700 px-3 text-white focus-within:ring-2">
        <Upload className="h-4 w-4" />파일 선택
        <input className="sr-only" type="file" disabled={!selected} multiple onChange={event => pick(event.target)} />
      </label>
      <label className={hasFolderPicker ? 'inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-md border bg-white px-3 focus-within:ring-2' : 'hidden'}>
        <FolderOpen className="h-4 w-4" />폴더 선택
        <input className="sr-only" type="file" ref={folder} disabled={!selected} multiple onChange={event => pick(event.target)} />
      </label>
    </div>
    {count > 0 && <p role="status" className="text-sm font-medium text-blue-800">선택한 항목에 파일 {count}개 첨부됨</p>}
    {!!editor.attachments.error && <p role="alert" className="text-sm text-red-700">첨부하지 못한 파일이 있습니다. 아래 파일 목록을 확인해 주세요.</p>}
    <p className="text-xs text-slate-600">항목당 10개 · 파일당 50MiB{hasFolderPicker && ' · PC 폴더 선택 시 하위 파일까지 한 항목에 첨부'}</p>
    {editor.attachments.pending && <p role="status" className="text-sm">파일을 첨부하는 중…</p>}
    {error && <p role="alert" className="break-all text-sm text-red-700">{error}</p>}
  </div>;
}
