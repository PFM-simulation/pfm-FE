'use client';

import { useEffect, useState } from 'react';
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

  const copyContent = () => {
    void navigator.clipboard.writeText(visibleContent);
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
  };

  const saveContent = () => {
    onSaveContent(draftContent);
    setIsEditing(false);
  };

  return (
    <Card className="relative z-20 overflow-hidden max-lg:col-span-2 max-md:col-span-1">
      <CardHeader className="relative cursor-pointer p-4 pb-2" onClick={() => setOpen(prev => !prev)}>
        <div className="flex min-w-0 items-center gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-2 text-sm font-semibold leading-tight tracking-tight">
              <FileText className="h-4 w-4 shrink-0" />
              <span className="min-w-0 truncate">AA_PFM_input.TXT</span>
              {isEditing && <span className="shrink-0 text-[10px] font-normal text-orange-500">(편집 중)</span>}
            </div>
          </div>
          <div className="relative z-30 flex shrink-0 items-center gap-0.5">
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 shrink-0"
              onClick={(event) => {
                event.stopPropagation();
                downloadContent();
              }}
              title="다운로드"
            >
              <Download className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 shrink-0"
              onClick={(event) => {
                event.stopPropagation();
                copyContent();
              }}
              title="클립보드에 복사"
            >
              <Copy className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 shrink-0"
              onClick={(event) => {
                event.stopPropagation();
                toggleEditing();
              }}
              title={isEditing ? '편집 취소' : '편집'}
            >
              <Pencil className={`h-3.5 w-3.5 ${isEditing ? 'text-orange-500' : ''}`} />
            </Button>
            <span className="flex h-7 w-5 shrink-0 items-center justify-center text-muted-foreground">
              {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </span>
          </div>
        </div>
      </CardHeader>

      {open && (
        <CardContent className="space-y-2 p-4 pt-2">
          {isEditing ? (
            <>
              <textarea
                className="min-h-[320px] w-full resize-y overflow-auto rounded border border-orange-300 bg-muted/50 p-2 font-mono text-[10px] leading-tight focus:border-orange-500 focus:outline-none"
                value={draftContent}
                onChange={(event) => setDraftContent(event.target.value)}
                spellCheck={false}
              />
              <div className="flex justify-end gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={cancelEditing}
                >
                  취소
                </Button>
                <Button
                  size="sm"
                  className="h-7 text-xs"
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
