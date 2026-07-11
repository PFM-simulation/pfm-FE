'use client';

import type { ReactNode } from 'react';

interface ResultExplorerWorkbenchViewProps {
  hasSelectedResult: boolean;
  children: ReactNode;
}

export function ResultExplorerWorkbenchView({
  hasSelectedResult,
  children,
}: ResultExplorerWorkbenchViewProps) {
  return (
    <div
      className="h-full min-h-0 min-w-0 overflow-x-hidden overflow-y-auto overscroll-y-contain p-3"
      data-has-selected-result={hasSelectedResult}
    >
      <div className="min-h-full min-w-0 w-full">
        {children}
      </div>
    </div>
  );
}
