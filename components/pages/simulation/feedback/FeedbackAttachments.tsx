'use client';

import Image from 'next/image';
import { useFeedbackAttachment } from './useFeedbackAttachment';
import { Download, File, Loader2, Presentation, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ApiErrorNotice } from '@/components/common/ApiErrorNotice';

/** Private raster previews and PPTX actions use the attachment's verified metadata. */
function FeedbackAttachmentItem({ formId, id, onRemove, onPreviewPptx, disabled }: { formId: string; id: string; onRemove?: (id: string) => void; onPreviewPptx?: (id: string) => void; disabled?: boolean }) {
  const { file, url, error, pending, download } = useFeedbackAttachment(formId, id);
  const isPptx = file?.fileName.toLowerCase().endsWith('.pptx') && file.contentType === 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
  return <div className="min-w-0 rounded-lg border bg-slate-50 p-2">
    {url && <Image unoptimized width={640} height={480} src={url} alt={file?.fileName ?? '연구 첨부 이미지'} className="mb-2 h-auto max-h-64 w-full rounded object-contain" />}
    <div className="flex min-w-0 items-start gap-2">
      <File className="h-4 w-4 shrink-0 text-slate-500" aria-hidden />
      <span className="min-w-0 flex-1 break-words text-xs [overflow-wrap:anywhere]">{file?.fileName ?? '첨부파일'}{file && <small className="ml-2 text-slate-500">{Math.ceil(file.sizeBytes / 1024)} KB</small>}</span>
    </div>
    <div className="mt-2 flex flex-wrap items-center justify-end gap-1">
      {isPptx && onPreviewPptx && <Button type="button" variant="outline" size="sm" className="h-9 shrink-0 gap-1" aria-label={`${file.fileName} 미리보기`} disabled={disabled} onClick={() => onPreviewPptx(id)}><Presentation className="h-4 w-4" /><span className="hidden sm:inline">미리보기</span></Button>}
      <Button type="button" variant="ghost" size="icon" className="h-8 w-8 shrink-0" aria-label={`${file?.fileName ?? '첨부파일'} 다운로드`} disabled={!file || pending || disabled} onClick={() => void download()}>{pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}</Button>
      {onRemove && <Button type="button" variant="ghost" size="icon" className="h-8 w-8 shrink-0" aria-label={`${file?.fileName ?? '첨부파일'} 제거`} disabled={disabled} onClick={() => onRemove(id)}><X className="h-4 w-4" /></Button>}
    </div>
    {!!error && <ApiErrorNotice error={error} compact />}
  </div>;
}

export function FeedbackAttachments({ formId, ids, onRemove, onPreviewPptx, disabled }: { formId: string; ids: string[]; onRemove?: (id: string) => void; onPreviewPptx?: (id: string) => void; disabled?: boolean }) {
  return <div className="grid min-w-0 gap-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 20rem), 1fr))' }}>{ids.map(id => <FeedbackAttachmentItem key={id} formId={formId} id={id} onRemove={onRemove} onPreviewPptx={onPreviewPptx} disabled={disabled} />)}</div>;
}
