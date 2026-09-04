'use client';

import { TextCopyButton } from '@/components/common/TextCopyButton';
import { useOptionalLanguage } from '@/components/providers/LanguageProvider';

interface InputFileCopyButtonProps {
  className?: string;
  content: string | null;
}

/** Copies the exact server-rendered input text without transforming it. */
export function InputFileCopyButton(props: InputFileCopyButtonProps) {
  const { t } = useOptionalLanguage();

  return (
    <TextCopyButton
      {...props}
      idleLabel={t('simulation2.inputPreview.copy')}
      copiedLabel={t('simulation2.inputPreview.copySuccess')}
      failedLabel={t('simulation2.inputPreview.copyFailed')}
    />
  );
}
