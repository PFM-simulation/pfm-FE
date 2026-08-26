'use client';

import { ArchiveX, Trash2 } from 'lucide-react';

import { useOptionalLanguage } from '@/components/providers/LanguageProvider';
import type { ChatSessionDeletionType } from '@/lib/api/chatSessions';

interface SessionDeletionTypeSelectorProps {
  idPrefix: string;
  value: ChatSessionDeletionType;
  disabled?: boolean;
  onChange: (value: ChatSessionDeletionType) => void;
}

/**
 * 세션 삭제 방식의 의미를 단일/복수 삭제 화면에서 동일하게 표시한다.
 */
export function SessionDeletionTypeSelector({
  idPrefix,
  value,
  disabled = false,
  onChange,
}: SessionDeletionTypeSelectorProps) {
  const { t } = useOptionalLanguage();

  const options: Array<{
    value: ChatSessionDeletionType;
    label: string;
    description: string;
    Icon: typeof ArchiveX;
  }> = [
    {
      value: 'soft',
      label: t('simulation2.sidebar.softDeleteLabel'),
      description: t('simulation2.sidebar.softDeleteDescription'),
      Icon: ArchiveX,
    },
    {
      value: 'hard',
      label: t('simulation2.sidebar.hardDeleteLabel'),
      description: t('simulation2.sidebar.hardDeleteDescription'),
      Icon: Trash2,
    },
  ];

  return (
    <fieldset className="space-y-2" disabled={disabled}>
      <legend className="mb-2 text-sm font-semibold">
        {t('simulation2.sidebar.deleteTypeLegend')}
      </legend>
      {options.map((option) => {
        const optionId = `${idPrefix}-${option.value}`;
        const isSelected = value === option.value;

        return (
          <label
            key={option.value}
            htmlFor={optionId}
            className={`flex cursor-pointer items-start gap-3 rounded-[var(--pfm-radius-control,0.5rem)] border p-3 transition-colors motion-reduce:transition-none ${
              isSelected
                ? option.value === 'hard'
                  ? 'border-[var(--pfm-status-danger,#b23b47)] bg-[color-mix(in_srgb,var(--pfm-status-danger,#b23b47)_8%,transparent)]'
                  : 'border-[var(--pfm-primary,#07539a)] bg-[var(--pfm-primary-soft,#eff6ff)]'
                : 'border-[var(--pfm-border,#e2e8f0)] hover:bg-[var(--pfm-surface-subtle,#f8fafc)]'
            } ${disabled ? 'cursor-not-allowed opacity-60' : ''}`}
          >
            <input
              id={optionId}
              type="radio"
              name={`${idPrefix}-deletion-type`}
              value={option.value}
              checked={isSelected}
              disabled={disabled}
              className="mt-1 h-4 w-4 shrink-0 accent-[var(--pfm-primary,#07539a)]"
              onChange={() => onChange(option.value)}
            />
            <option.Icon
              className={`mt-0.5 h-4 w-4 shrink-0 ${
                option.value === 'hard'
                  ? 'text-[var(--pfm-status-danger,#b23b47)]'
                  : 'text-[var(--pfm-primary,#07539a)]'
              }`}
              aria-hidden="true"
            />
            <span className="min-w-0">
              <span className="block text-sm font-semibold">{option.label}</span>
              <span className="mt-1 block text-xs leading-5 text-[var(--pfm-text-muted,#64748b)]">
                {option.description}
              </span>
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}
