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
      className="h-full min-h-0 overflow-y-auto p-3"
      data-has-selected-result={hasSelectedResult}
    >
      <div className="min-h-full">
        {children}
      </div>
    </div>
  );
}
