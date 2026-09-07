'use client';

import { useEffect, useState } from 'react';

const PENDING_MESSAGE_KEYS = [
  'simulation2.chat.assistantPending',
  'simulation2.chat.assistantPendingReviewContent',
  'simulation2.chat.assistantPendingCheckInformation',
  'simulation2.chat.assistantPendingOrganizeDetails',
  'simulation2.chat.assistantPendingReviewDetails',
  'simulation2.chat.assistantPendingCheckFurther',
  'simulation2.chat.assistantPendingTailorContent',
  'simulation2.chat.assistantPendingPrepareDetails',
  'simulation2.chat.assistantPendingComposeResponse',
  'simulation2.chat.assistantPendingPrepareResponse',
] as const;

interface AssistantPendingAnimation {
  messageKey: (typeof PENDING_MESSAGE_KEYS)[number];
  dotCount: number;
}

/** Presentation only: the messages never represent backend processing stages. */
export function useAssistantPendingAnimation(): AssistantPendingAnimation {
  const [messageIndex, setMessageIndex] = useState(0);
  const [dotCount, setDotCount] = useState(1);

  useEffect(() => {
    // Ordered rotation visits every phrase without immediate repetition, including wraparound.
    const messageTimer = window.setInterval(() => {
      setMessageIndex(current => (current + 1) % PENDING_MESSAGE_KEYS.length);
    }, 4000);
    const dotsTimer = window.setInterval(() => {
      setDotCount(current => current % 3 + 1);
    }, 450);

    return () => {
      window.clearInterval(messageTimer);
      window.clearInterval(dotsTimer);
    };
  }, []);

  return { messageKey: PENDING_MESSAGE_KEYS[messageIndex], dotCount };
}
