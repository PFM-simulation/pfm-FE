'use client';

import type { ReactNode } from 'react';

import styles from './WorkbenchView.module.css';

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
      className={styles.resultView}
      data-has-selected-result={hasSelectedResult}
    >
      <div className={styles.resultContent}>
        {children}
      </div>
    </div>
  );
}
