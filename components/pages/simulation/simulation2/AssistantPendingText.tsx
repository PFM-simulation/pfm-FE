'use client';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import { useAssistantPendingAnimation } from './useAssistantPendingAnimation';
import styles from './ChatPanel.module.css';

/** Mounted only while awaiting the assistant; unmounting owns animation cleanup. */
export function AssistantPendingText() {
  const { t } = useOptionalLanguage();
  const { messageKey, dotCount } = useAssistantPendingAnimation();

  return (
    <span className={styles.pendingText} data-chat-pending-text>
      {/* Announce a stable pending status, not each decorative dot or rotating phrase. */}
      <span className="sr-only">{t('simulation2.chat.assistantStatusPending')}</span>
      <span aria-hidden="true">
        <span key={messageKey} className={styles.pendingPhrase} data-chat-pending-phrase>
          {t(messageKey)}
        </span>
        <span className={styles.pendingDots} data-chat-pending-dots>{'.'.repeat(dotCount)}</span>
      </span>
    </span>
  );
}
