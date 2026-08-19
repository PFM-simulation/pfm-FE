'use client';

import type { ReactNode } from 'react';

interface ChatWorkbenchViewProps {
  children: ReactNode;
}

export function ChatWorkbenchView({
  children,
}: ChatWorkbenchViewProps) {
  return (
    <div className="h-full min-h-0 p-0">
      <div className="h-full min-h-0 overflow-hidden">
        {children}
      </div>
    </div>
  );
}
