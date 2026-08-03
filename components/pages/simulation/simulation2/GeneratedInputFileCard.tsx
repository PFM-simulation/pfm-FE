'use client';

import { useId, useState } from 'react';
import { ChevronDown, ChevronUp, Download, FileCheck2 } from 'lucide-react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { LAB_SIMULATION_PREVIEW_FILENAME } from '@/lib/api/simulations';

interface GeneratedInputFileCardProps {
  content: string;
}

export function GeneratedInputFileCard({ content }: GeneratedInputFileCardProps) {
  const { t } = useOptionalLanguage();
  const [open, setOpen] = useState(false);
  const disclosureId = useId();
  const contentId = useId();

  const downloadContent = () => {
    const blob = new Blob([content], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = LAB_SIMULATION_PREVIEW_FILENAME;
    anchor.click();
    URL.revokeObjectURL(url);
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
          onClick={() => setOpen(value => !value)}
        >
          <FileCheck2 className="h-4 w-4 shrink-0 text-[var(--pfm-status-success,#166a4f)]" aria-hidden="true" />
          <span className="flex min-w-0 flex-1 flex-col leading-tight">
            <span className="truncate text-sm font-semibold">{LAB_SIMULATION_PREVIEW_FILENAME}</span>
            <span className="text-[10px] font-normal text-muted-foreground">
              {t('simulation2.inputPreview.readOnly')}
            </span>
          </span>
          <span className="flex h-7 w-5 shrink-0 items-center justify-center text-muted-foreground" aria-hidden="true">
            {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </span>
        </button>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-9 w-9 shrink-0 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
          onClick={downloadContent}
          aria-label={t('simulation2.inputPreview.download')}
          title={t('simulation2.inputPreview.download')}
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
      </CardHeader>

      {open && (
        <CardContent
          id={contentId}
          role="region"
          aria-labelledby={disclosureId}
          className="space-y-2 p-4 pt-2"
        >
          <p className="rounded-[var(--pfm-radius-control,0.5rem)] border border-[color:color-mix(in_srgb,var(--pfm-status-info,#1170bd)_25%,transparent)] bg-[var(--pfm-status-info-soft,#e8f2fc)] px-3 py-2 text-xs leading-relaxed text-[var(--pfm-status-info,#1170bd)]">
            {t('simulation2.inputPreview.readOnlyHint')}
          </p>
          <pre className="max-h-[360px] max-w-full overflow-auto rounded bg-muted/50 p-2 font-mono text-[10px] leading-tight">
            {content}
          </pre>
        </CardContent>
      )}
    </Card>
  );
}
