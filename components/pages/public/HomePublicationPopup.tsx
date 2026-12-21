'use client';

import { useId, type JSX } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useHomePaperThumbnail } from '@/components/public-site/useHomePaperThumbnail';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import { useHomePublicationPopup } from './useHomePublicationPopup';
import { useResearchPopupDrag } from './useResearchPopupDrag';
import styles from './HomePublicationPopup.module.css';

/** Share research content between the desktop and mobile non-modal floating cards. */
export function HomePublicationPopup(): JSX.Element | null {
  const { t } = useLanguage();
  const controller = useHomePublicationPopup();
  const { popups, activeIndex, isDesktop } = controller;
  const drag = useResearchPopupDrag(isDesktop, popups.length > 0);
  const titleId = useId();
  const paper = popups[activeIndex];
  const paperImage = useHomePaperThumbnail(paper?.imageUrl ?? '');
  if (!paper) return null;
  const isReport = paper.kind === 'report';

  return (
    <article ref={drag.cardRef} role="dialog" aria-modal="false" aria-labelledby={titleId}
      data-research-layout={isDesktop ? 'desktop' : 'mobile'}
      className={`${styles.card} ${isDesktop ? styles.desktop : styles.mobile}`}
      style={isDesktop && drag.position ? { left: drag.position.x, top: drag.position.y } : undefined}
      onKeyDown={event => {
        if (event.key === 'Escape') {
          event.stopPropagation();
          controller.close();
        }
      }}>
      {isDesktop && <div className={styles.dragHandle} data-research-drag-handle
        data-dragging={drag.isDragging} {...drag.headerEvents} aria-hidden="true"><span /></div>}
      <Button variant="ghost" size="icon" className={`${styles.iconButton} ${styles.closeButton}`}
        aria-label={t('home.publicationPopup.close')} onClick={controller.close}>
        <X aria-hidden="true" />
      </Button>

      <div className={styles.body}>
        <div className={styles.thumbnailFrame}>
          <a href={paper.linkUrl} target="_blank" rel="noopener noreferrer" className={styles.thumbnail}
            aria-label={`${paper.title} — ${t(isReport ? 'home.publicationPopup.openReport' : 'home.publicationPopup.openLink')}`}>
            {/* Static screenshots and existing CMS image variants share the same thumbnail boundary. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={paperImage.src} srcSet={paperImage.srcSet} onError={paperImage.onError}
              alt={`${paper.title} ${t('home.publicationPopup.firstPage')}`}
              sizes="(min-width: 1024px) 560px, (min-width: 384px) 360px, calc(100vw - 24px)"
              loading="eager" fetchPriority="high" decoding="async"
              width={isReport ? 1440 : 170} height={isReport ? 900 : 230} className={styles.thumbnailImage} />
          </a>
        </div>
        <div className={styles.paperDetails}>
          <h3 id={titleId} className={styles.paperTitle} title={paper.title}>{paper.title}</h3>
          <p className={styles.thumbnailHint}>{t(isReport ? 'home.publicationPopup.reportHint' : 'home.publicationPopup.thumbnailHint')}</p>
          {(paper.journal || paper.year) && <p className={styles.metadata}>{[paper.journal, paper.year].filter(Boolean).join(' · ')}</p>}
          {paper.summary && <p className={styles.summary}>{paper.summary}</p>}
        </div>
      </div>

      <div className={styles.actions}>
        {popups.length > 1 && <nav className={styles.carousel} aria-label={t('home.publicationPopup.carousel')}>
          <Button variant="ghost" size="icon" className={styles.iconButton} aria-label={t('home.publicationPopup.previous')}
            onClick={() => controller.selectPaper((activeIndex - 1 + popups.length) % popups.length)}><ChevronLeft aria-hidden="true" /></Button>
          <div className={styles.indicators} aria-hidden="true">
            {popups.map((popup, index) => <span key={popup.id} data-active={index === activeIndex} />)}
          </div>
          <span className={styles.publicationStatus} aria-live="polite" aria-atomic="true">{activeIndex + 1} / {popups.length}</span>
          <Button variant="ghost" size="icon" className={styles.iconButton} aria-label={t('home.publicationPopup.next')}
            onClick={() => controller.selectPaper((activeIndex + 1) % popups.length)}><ChevronRight aria-hidden="true" /></Button>
        </nav>}
        <Button variant="ghost" className={styles.suppressButton} onClick={() => controller.suppress(7)}>
          {t('home.publicationPopup.dismissWeek')}
        </Button>
      </div>
    </article>
  );
}
