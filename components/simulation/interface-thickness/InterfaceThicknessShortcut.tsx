'use client';

import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { InterfaceThicknessPanel } from './InterfaceThicknessPanel';

const label = '계면 두께 분석';

/** 두 계면 사이의 거리를 표시한다. 창을 열면 기존 결과만 조회한다. */
export function InterfaceThicknessShortcut({ resultId }: { resultId: string }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button type="button" title={label} aria-label={label} data-ui-tooltip-align="end">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M2 2h20M2 22h20" />
            <path d="M12 5v14M8 9l4-4 4 4M8 15l4 4 4-4" />
          </svg>
        </button>
      </DialogTrigger>
      <DialogContent aria-describedby={undefined} className="max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-2xl overflow-y-auto rounded-lg p-4 sm:p-6">
        <DialogTitle className="sr-only">{label}</DialogTitle>
        <InterfaceThicknessPanel resultId={resultId} />
      </DialogContent>
    </Dialog>
  );
}
