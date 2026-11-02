'use client';

import type { ReactNode } from 'react';
import { useEffect, useId, useRef } from 'react';
import { ChevronRight } from 'lucide-react';

import styles from './ContextPanelSection.module.css';
import { usePersistentWorkbenchDisclosure } from './usePersistentWorkbenchDisclosure';
import type { WorkbenchDisclosureKey } from './workbenchPreferencesStorage';

interface ContextPanelSectionProps {
  title: ReactNode;
  children: ReactNode;
  persistenceKey: WorkbenchDisclosureKey;
  defaultOpen?: boolean;
  openOnEvent?: string;
  unmountOnCollapse?: boolean;
  headingLevel?: 2 | 3;
  titleAccessory?: ReactNode;
  headerAccessory?: ReactNode;
  className?: string;
  contentClassName?: string;
}

/** Renders a flat, independently collapsible section for the workbench context panel. */
export function ContextPanelSection({
  title,
  children,
  persistenceKey,
  defaultOpen = true,
  openOnEvent,
  unmountOnCollapse = false,
  headingLevel = 3,
  titleAccessory = null,
  headerAccessory = null,
  className = '',
  contentClassName = '',
}: ContextPanelSectionProps) {
  const [isOpen, setIsOpen] = usePersistentWorkbenchDisclosure(
    persistenceKey,
    defaultOpen,
  );
  const generatedId = useId();
  const triggerId = `${generatedId}-trigger`;
  const contentId = `${generatedId}-content`;
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  const sectionRef = useRef<HTMLElement | null>(null);

  // 캔버스 진입점에서 요청하면 같은 워크벤치의 접힌 도구 영역도 함께 연다.
  useEffect(() => {
    if (!openOnEvent) return;
    const workbench = sectionRef.current?.closest('[data-pfm-workbench]');
    const openSection = () => setIsOpen(true);
    workbench?.addEventListener(openOnEvent, openSection);
    return () => workbench?.removeEventListener(openOnEvent, openSection);
  }, [openOnEvent, setIsOpen]);

  return (
    <section ref={sectionRef} className={`${styles.section} ${className}`.trim()}>
      <div className={styles.header}>
        <Heading className={styles.heading}>
          <button
            id={triggerId}
            type="button"
            className={styles.trigger}
            aria-expanded={isOpen}
            aria-controls={contentId}
            onClick={() => setIsOpen(currentIsOpen => !currentIsOpen)}
          >
            <ChevronRight className={styles.chevron} aria-hidden="true" />
            <span className={styles.title}>{title}</span>
            {titleAccessory && (
              <span className={styles.titleAccessory}>{titleAccessory}</span>
            )}
          </button>
        </Heading>

        {headerAccessory && (
          <div className={styles.accessory}>{headerAccessory}</div>
        )}
      </div>

      <div
        id={contentId}
        role="region"
        className={`${styles.content} ${contentClassName}`.trim()}
        aria-labelledby={triggerId}
        hidden={!isOpen}
      >
        {(!unmountOnCollapse || isOpen) && children}
      </div>
    </section>
  );
}
