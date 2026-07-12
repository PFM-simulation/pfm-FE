'use client';

import type { ReactNode } from 'react';

import styles from './WorkbenchView.module.css';

interface ChatWorkbenchViewProps {
  children: ReactNode;
}

export function ChatWorkbenchView({
  children,
}: ChatWorkbenchViewProps) {
  return (
    <div className={styles.chatView}>
      <div className={styles.chatContent}>
        {children}
      </div>
    </div>
  );
}
