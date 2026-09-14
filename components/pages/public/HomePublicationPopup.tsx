'use client';

import { useId, type JSX } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink, FileText, X } from 'lucide-react';
import { CmsImage } from '@/components/cms/CmsImage';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import { useHomePublicationPopup } from './useHomePublicationPopup';
import { useResearchPopupDrag } from './useResearchPopupDrag';
import styles from './HomePublicationPopup.module.css';

/** Render one non-modal research carousel with separate desktop and mobile layout rules. */
export function HomePublicationPopup(): JSX.Element | null {
  const { t } = useLanguage();
  const controller = useHomePublicationPopup();
  const { popups, activeIndex, isDesktop } = controller;
  const drag = useResearchPopupDrag(isDesktop, popups.length > 0);
  const headingId = useId();
  const paper = popups[activeIndex];
  if (!paper) return null;

  return (
    <article
      ref={drag.cardRef}
      role="dialog"
      aria-modal="false"
      aria-labelledby={headingId}
      data-research-layout={isDesktop ? 'desktop' : 'mobile'}
      className={`${styles.card} ${isDesktop ? styles.desktop : styles.mobile}`}
      style={isDesktop && drag.position ? { left: drag.position.x, top: drag.position.y } : undefined}
      onKeyDown={event => {
        if (event.key === 'Escape' && !(event.target instanceof HTMLSelectElement)) {
          event.stopPropagation();
          controller.close();
        }
      }}
    >
      <header className={styles.header} data-dragging={drag.isDragging} {...drag.headerEvents}>
        <span className={styles.documentIcon}><FileText size={19} aria-hidden="true" /></span>
        <div className={styles.heading}>
          <p className={styles.eyebrow}>LATEST RESEARCH</p>
          <h2 id={headingId}>{t('home.publicationPopup.heading')}</h2>
        </div>
        <Button variant="ghost" size="icon" className={styles.iconButton} aria-label={t('home.publicationPopup.close')} onClick={controller.close}>
          <X aria-hidden="true" />
        </Button>
      </header>

      <div className={styles.body}>
        <div className={styles.paper}>
          <a href={paper.linkUrl} target="_blank" rel="noopener noreferrer" className={styles.thumbnail}
            aria-label={`${paper.title} — ${t('home.publicationPopup.openLink')}`}>
            <CmsImage src={paper.imageUrl} alt={`${paper.title} ${t('home.publicationPopup.firstPage')}`}
              width={170} height={230} className={styles.thumbnailImage} />
          </a>
          <div className={styles.paperDetails}>
            <p className={styles.publicationStatus} aria-live="polite" aria-atomic="true">
              {activeIndex + 1} / {popups.length} <span aria-hidden="true">·</span> {t('home.publicationPopup.recent')}
            </p>
            <h3 className={styles.paperTitle} title={paper.title}>{paper.title}</h3>
            {(paper.journal || paper.year) && <p className={styles.metadata}>{[paper.journal, paper.year].filter(Boolean).join(' · ')}</p>}
          </div>
        </div>
        {paper.summary && <p className={styles.summary}>{paper.summary}</p>}
      </div>

      <div className={styles.actions}>
        {popups.length > 1 && <nav className={styles.carousel} aria-label={t('home.publicationPopup.carousel')}>
          <Button variant="ghost" size="icon" className={styles.iconButton} aria-label={t('home.publicationPopup.previous')}
            onClick={() => controller.selectPaper((activeIndex - 1 + popups.length) % popups.length)}><ChevronLeft aria-hidden="true" /></Button>
          <div className={styles.indicators} aria-hidden="true">
            {popups.map((popup, index) => <span key={popup.id} data-active={index === activeIndex} />)}
          </div>
          <Button variant="ghost" size="icon" className={styles.iconButton} aria-label={t('home.publicationPopup.next')}
            onClick={() => controller.selectPaper((activeIndex + 1) % popups.length)}><ChevronRight aria-hidden="true" /></Button>
        </nav>}
        <Button asChild className={styles.primaryButton}>
          <a href={paper.linkUrl} target="_blank" rel="noopener noreferrer">
            {t('home.publicationPopup.openLink')}<ExternalLink aria-hidden="true" />
          </a>
        </Button>
      </div>

      <footer className={styles.footer}>
        <select className={styles.suppression} value="" aria-label={t('home.publicationPopup.suppression')}
          onChange={event => {
            if (event.target.value === '1' || event.target.value === '7') controller.suppress(event.target.value === '1' ? 1 : 7);
          }}>
          <option value="" disabled>{t('home.publicationPopup.suppression')}</option>
          <option value="1">{t('home.publicationPopup.dismissToday')}</option>
          <option value="7">{t('home.publicationPopup.dismissWeek')}</option>
        </select>
        <Button variant="ghost" className={styles.footerClose} onClick={controller.close}>{t('home.publicationPopup.closeShort')}</Button>
      </footer>
    </article>
  );
}
