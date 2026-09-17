'use client';

import { useId, useRef, type JSX } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { CmsImage } from '@/components/cms/CmsImage';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import { useHomePublicationPopup } from './useHomePublicationPopup';
import { useResearchPopupDrag } from './useResearchPopupDrag';
import styles from './HomePublicationPopup.module.css';

/** Share research content between the desktop floating card and the mobile modal. */
export function HomePublicationPopup(): JSX.Element | null {
  const { t } = useLanguage();
  const controller = useHomePublicationPopup();
  const { popups, activeIndex, isDesktop } = controller;
  const drag = useResearchPopupDrag(isDesktop, popups.length > 0);
  const headingId = useId();
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const paper = popups[activeIndex];
  if (!paper) return null;

  const content = (
    <>
      <header className={styles.header} data-dragging={drag.isDragging} {...drag.headerEvents}>
        <div className={styles.heading}>
          {isDesktop
            ? <h2 id={headingId}>{t('home.publicationPopup.heading')}</h2>
            : <Dialog.Title asChild><h2>{t('home.publicationPopup.heading')}</h2></Dialog.Title>}
        </div>
        <Button variant="ghost" size="icon" className={styles.iconButton} aria-label={t('home.publicationPopup.close')} onClick={controller.close}>
          <X aria-hidden="true" />
        </Button>
      </header>

      <div className={styles.body}>
        <div className={styles.paper}>
          <div className={styles.thumbnailFrame}>
            <a href={paper.linkUrl} target="_blank" rel="noopener noreferrer" className={styles.thumbnail}
              aria-label={`${paper.title} — ${t('home.publicationPopup.openLink')}`}>
              <CmsImage src={paper.imageUrl} alt={`${paper.title} ${t('home.publicationPopup.firstPage')}`}
                width={170} height={230} className={styles.thumbnailImage} />
            </a>
          </div>
          <div className={styles.paperDetails}>
            <h3 className={styles.paperTitle} title={paper.title}>{`Unified - ${paper.title}`}</h3>
            <p className={styles.thumbnailHint}>{t('home.publicationPopup.thumbnailHint')}</p>
            {(paper.journal || paper.year) && <p className={styles.metadata}>{[paper.journal, paper.year].filter(Boolean).join(' · ')}</p>}
          </div>
        </div>
        {paper.summary && <p className={styles.summary}>{paper.summary}</p>}
      </div>

      {popups.length > 1 && <div className={styles.actions}>
        <nav className={styles.carousel} aria-label={t('home.publicationPopup.carousel')}>
          <Button variant="ghost" size="icon" className={styles.iconButton} aria-label={t('home.publicationPopup.previous')}
            onClick={() => controller.selectPaper((activeIndex - 1 + popups.length) % popups.length)}><ChevronLeft aria-hidden="true" /></Button>
          <div className={styles.indicators} aria-hidden="true">
            {popups.map((popup, index) => <span key={popup.id} data-active={index === activeIndex} />)}
          </div>
          <span className={styles.publicationStatus} aria-live="polite" aria-atomic="true">{activeIndex + 1} / {popups.length}</span>
          <Button variant="ghost" size="icon" className={styles.iconButton} aria-label={t('home.publicationPopup.next')}
            onClick={() => controller.selectPaper((activeIndex + 1) % popups.length)}><ChevronRight aria-hidden="true" /></Button>
        </nav>
      </div>}
    </>
  );

  if (isDesktop) {
    return (
      <article ref={drag.cardRef} role="dialog" aria-modal="false" aria-labelledby={headingId}
        data-research-layout="desktop" className={`${styles.card} ${styles.desktop}`}
        style={drag.position ? { left: drag.position.x, top: drag.position.y } : undefined}
        onKeyDown={event => {
          if (event.key === 'Escape') {
            event.stopPropagation();
            controller.close();
          }
        }}>
        {content}
      </article>
    );
  }

  return (
    <Dialog.Root open modal onOpenChange={open => { if (!open) controller.close(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className={styles.mobileOverlay} />
        <Dialog.Content className={`${styles.card} ${styles.mobile}`} data-research-layout="mobile"
          aria-describedby={undefined}
          onOpenAutoFocus={() => {
            previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
          }}
          onCloseAutoFocus={event => {
            event.preventDefault();
            if (previousFocusRef.current?.isConnected) previousFocusRef.current.focus({ preventScroll: true });
          }}>
          {content}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
