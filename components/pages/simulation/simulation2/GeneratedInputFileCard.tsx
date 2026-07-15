'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Copy, Download, FileText, Pencil } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';

interface GeneratedInputFileCardProps {
  content: string;
  onSaveContent: (content: string) => void;
}

export function GeneratedInputFileCard({
  content,
  onSaveContent,
}: GeneratedInputFileCardProps) {
  const [open, setOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [draftContent, setDraftContent] = useState(content);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const disclosureId = useId();
  const contentId = useId();
  const editorId = useId();
  const editToggleRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!isEditing) {
      setDraftContent(content);
    }
  }, [content, isEditing]);

  const visibleContent = isEditing ? draftContent : content;

  const downloadContent = () => {
    const blob = new Blob([visibleContent], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'AA_PFM_input.TXT';
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const copyContent = async () => {
    setCopyStatus('idle');
    try {
      await navigator.clipboard.writeText(visibleContent);
      setCopyStatus('copied');
    } catch {
      setCopyStatus('failed');
    }
  };

  const toggleEditing = () => {
    if (!isEditing) {
      setDraftContent(content);
      setOpen(true);
      setIsEditing(true);
      return;
    }

    setDraftContent(content);
    setIsEditing(false);
  };

  const cancelEditing = () => {
    setDraftContent(content);
    setIsEditing(false);
    editToggleRef.current?.focus();
  };

  const saveContent = () => {
    onSaveContent(draftContent);
    setIsEditing(false);
    editToggleRef.current?.focus();
  };

  return (
    <Card className="relative z-20 overflow-hidden max-lg:col-span-2 max-md:col-span-1">
      <CardHeader className="relative flex-row items-center gap-1 space-y-0 p-4 pb-2">
        <button
          id={disclosureId}
          type="button"
          className="flex min-h-9 min-w-0 flex-1 items-center gap-2 rounded-[var(--pfm-radius-control,0.5rem)] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 [@media(pointer:coarse)]:min-h-11"
          aria-expanded={open}
          aria-controls={contentId}
          onClick={() => setOpen(prev => !prev)}
        >
          <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="flex min-w-0 flex-1 items-center gap-2 text-sm font-semibold leading-tight tracking-tight">
            <span className="min-w-0 truncate">AA_PFM_input.TXT</span>
            {isEditing && <span className="shrink-0 text-[10px] font-normal text-orange-500">(편집 중)</span>}
          </span>
          <span className="flex h-7 w-5 shrink-0 items-center justify-center text-muted-foreground" aria-hidden="true">
            {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </span>
        </button>

        <div className="flex shrink-0 items-center gap-0.5">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 shrink-0 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
            onClick={downloadContent}
            aria-label="다운로드"
            title="다운로드"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 shrink-0 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
            onClick={() => void copyContent()}
            aria-label={copyStatus === 'failed' ? '클립보드 복사 실패. 다시 시도' : '클립보드에 복사'}
            title={copyStatus === 'failed' ? '클립보드 복사 실패. 다시 시도' : '클립보드에 복사'}
          >
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
          <span className="sr-only" role="status">
            {copyStatus === 'copied' ? '클립보드에 복사했습니다.' : copyStatus === 'failed' ? '클립보드에 복사하지 못했습니다.' : ''}
          </span>
          <Button
            ref={editToggleRef}
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 shrink-0 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
            onClick={toggleEditing}
            aria-label={isEditing ? '편집 취소' : '편집'}
            aria-pressed={isEditing}
            title={isEditing ? '편집 취소' : '편집'}
          >
            <Pencil className={`h-3.5 w-3.5 ${isEditing ? 'text-orange-500' : ''}`} aria-hidden="true" />
          </Button>
        </div>
      </CardHeader>

      {open && (
        <CardContent
          id={contentId}
          role="region"
          aria-labelledby={disclosureId}
          className="space-y-2 p-4 pt-2"
        >
          {isEditing ? (
            <>
              <label className="sr-only" htmlFor={editorId}>AA_PFM_input.TXT 내용</label>
              <textarea
                id={editorId}
                name="generatedInputContent"
                className="h-[clamp(8rem,35svh,20rem)] min-h-32 max-h-[55svh] w-full resize-y overflow-auto rounded border border-orange-300 bg-muted/50 p-2 font-mono text-[10px] leading-tight focus:border-orange-500 focus:outline-none"
                value={draftContent}
                onChange={(event) => setDraftContent(event.target.value)}
                spellCheck={false}
              />
              <div className="flex justify-end gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs [@media(pointer:coarse)]:h-11"
                  onClick={cancelEditing}
                >
                  취소
                </Button>
                <Button
                  size="sm"
                  className="h-7 text-xs [@media(pointer:coarse)]:h-11"
                  onClick={saveContent}
                >
                  저장
                </Button>
              </div>
            </>
          ) : (
            <pre className="max-h-[360px] max-w-full overflow-auto rounded bg-muted/50 p-2 font-mono text-[10px] leading-tight">
              {content}
            </pre>
          )}
        </CardContent>
      )}
    </Card>
  );
}
