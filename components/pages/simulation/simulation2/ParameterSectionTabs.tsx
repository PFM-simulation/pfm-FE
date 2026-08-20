import {
  useRef,
  type KeyboardEvent,
} from 'react';

import { cn } from '@/lib/utils';

export interface ParameterSectionTabItem {
  id: string;
  numberLabel: string;
  label: string;
  detail?: string;
}

interface ParameterSectionTabsProps {
  sections: ParameterSectionTabItem[];
  activeSectionId: string;
  idPrefix: string;
  ariaLabel: string;
  onSectionChange: (sectionId: string) => void;
}

export function getParameterSectionTabId(idPrefix: string, sectionId: string): string {
  return `${idPrefix}-section-tab-${sectionId}`;
}

export function getParameterSectionPanelId(idPrefix: string, sectionId: string): string {
  return `${idPrefix}-section-panel-${sectionId}`;
}

/**
 * Compact, horizontally scrollable section navigation for the parameter editor.
 * Arrow keys move and activate the neighboring section so the selected panel and
 * keyboard focus always stay in sync.
 */
export function ParameterSectionTabs({
  sections,
  activeSectionId,
  idPrefix,
  ariaLabel,
  onSectionChange,
}: ParameterSectionTabsProps) {
  const tabRefs = useRef(new Map<string, HTMLButtonElement>());

  const activateSectionAtIndex = (index: number) => {
    const nextSection = sections[index];
    if (!nextSection) return;

    onSectionChange(nextSection.id);
    tabRefs.current.get(nextSection.id)?.focus();
  };

  const handleTabKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    currentIndex: number,
  ) => {
    let nextIndex: number | null = null;

    if (event.key === 'ArrowRight') {
      nextIndex = (currentIndex + 1) % sections.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (currentIndex - 1 + sections.length) % sections.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = sections.length - 1;
    }

    if (nextIndex === null) return;
    event.preventDefault();
    activateSectionAtIndex(nextIndex);
  };

  return (
    <div className="border-b border-[var(--pfm-border,#e2e8f0)] py-3">
      <div
        role="tablist"
        aria-label={ariaLabel}
        aria-orientation="horizontal"
        className="flex max-w-full gap-1.5 overflow-x-auto overscroll-x-contain pb-1 [scrollbar-width:thin]"
      >
        {sections.map((section, index) => {
          const isActive = section.id === activeSectionId;

          return (
            <button
              key={section.id}
              ref={(element) => {
                if (element) {
                  tabRefs.current.set(section.id, element);
                } else {
                  tabRefs.current.delete(section.id);
                }
              }}
              id={getParameterSectionTabId(idPrefix, section.id)}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-controls={getParameterSectionPanelId(idPrefix, section.id)}
              tabIndex={isActive ? 0 : -1}
              title={section.detail ? `${section.label} · ${section.detail}` : section.label}
              className={cn(
                'group inline-flex min-h-10 shrink-0 items-center gap-2 rounded-[var(--pfm-radius-control,0.5rem)] border px-2.5 py-1.5 text-left transition-colors',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pfm-primary,#07539a)] focus-visible:ring-offset-2',
                '[@media(pointer:coarse)]:min-h-11',
                isActive
                  ? 'border-[var(--pfm-primary,#07539a)] bg-[var(--pfm-primary,#07539a)] text-white shadow-sm'
                  : 'border-[var(--pfm-border,#d9e2ec)] bg-[var(--pfm-surface,#fff)] text-[var(--pfm-text,#132238)] hover:border-[var(--pfm-primary,#07539a)] hover:bg-[var(--pfm-surface-subtle,#f7f9fc)]',
              )}
              onClick={() => onSectionChange(section.id)}
              onKeyDown={event => handleTabKeyDown(event, index)}
            >
              <span
                className={cn(
                  'font-mono text-[0.6875rem] font-bold tabular-nums',
                  isActive ? 'text-white' : 'text-[var(--pfm-primary,#07539a)]',
                )}
                aria-hidden="true"
              >
                {section.numberLabel}
              </span>
              <span className="max-w-32 truncate text-xs font-semibold">{section.label}</span>
              {section.detail && (
                <span
                  className={cn(
                    'text-[0.625rem] tabular-nums',
                    isActive ? 'text-white/75' : 'text-[var(--pfm-text-muted,#64748b)]',
                  )}
                >
                  {section.detail}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
