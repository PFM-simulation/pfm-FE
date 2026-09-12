'use client';

import { useEffect, useMemo, useState } from 'react';
import { ExternalLink, X } from 'lucide-react';

import { CmsImage } from '@/components/cms/CmsImage';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import { useAllCmsRecordsQuery } from '@/hooks/useCmsQueries';
import {
  type CmsPublicationPopupData,
  selectPublicationPopups,
} from '@/lib/cmsPublicationPopups';
import {
  dismissHomePublicationPopupToday,
  getMillisecondsUntilNextLocalDay,
  isHomePublicationPopupDismissedToday,
} from './homePublicationPopupStorage';

const DESKTOP_POPUP_MEDIA_QUERY = '(min-width: 1024px)';

interface PopupDismissalState {
  popupSignature: string;
  dismissedPopupIds: number[];
}

/** Owns the desktop-only public popup collection, layout and dismissal interaction. */
export function HomePublicationPopup() {
  const { t } = useLanguage();
  const [isDesktop, setIsDesktop] = useState(false);
  const [closedPopupIds, setClosedPopupIds] = useState<number[]>([]);
  const [dismissalState, setDismissalState] = useState<PopupDismissalState | null>(null);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;

    const mediaQuery = window.matchMedia(DESKTOP_POPUP_MEDIA_QUERY);
    const syncDesktop = (matches: boolean) => setIsDesktop(matches);
    const handleChange = (event: MediaQueryListEvent) => syncDesktop(event.matches);

    syncDesktop(mediaQuery.matches);
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  const popupsQuery = useAllCmsRecordsQuery<CmsPublicationPopupData>(
    'popups',
    { active: true },
    isDesktop,
  );
  const popups = useMemo(
    () => selectPublicationPopups(popupsQuery.data ?? []),
    [popupsQuery.data],
  );
  const popupSignature = useMemo(
    () => popups.map(popup => popup.id).join(','),
    [popups],
  );

  useEffect(() => {
    if (!popups.length) {
      setDismissalState(null);
      return;
    }

    setDismissalState({
      popupSignature,
      dismissedPopupIds: popups
        .filter(popup => isHomePublicationPopupDismissedToday(popup.id))
        .map(popup => popup.id),
    });
  }, [popupSignature, popups]);

  useEffect(() => {
    if (!dismissalState?.dismissedPopupIds.length) return undefined;

    const timerId = window.setTimeout(() => {
      setDismissalState(current => current
        ? { ...current, dismissedPopupIds: [] }
        : current);
    }, getMillisecondsUntilNextLocalDay());

    return () => window.clearTimeout(timerId);
  }, [dismissalState]);

  if (
    !isDesktop
    || !popups.length
    || dismissalState?.popupSignature !== popupSignature
  ) {
    return null;
  }

  const visiblePopups = popups.filter(popup => (
    !closedPopupIds.includes(popup.id)
    && !dismissalState.dismissedPopupIds.includes(popup.id)
  ));

  if (!visiblePopups.length) return null;

  const closePopup = (popupId: number) => {
    setClosedPopupIds(current => current.includes(popupId) ? current : [...current, popupId]);
  };
  const dismissToday = (popupId: number) => {
    dismissHomePublicationPopupToday(popupId);
    setDismissalState(current => {
      if (!current || current.dismissedPopupIds.includes(popupId)) return current;
      return {
        ...current,
        dismissedPopupIds: [...current.dismissedPopupIds, popupId],
      };
    });
  };

  return (
    <div
      className="fixed left-5 top-5 z-50 flex max-w-[calc(100vw-2.5rem)] items-start gap-3 overflow-x-auto pb-1"
      role="region"
      aria-label={t('home.publicationPopup.regionLabel')}
    >
      {visiblePopups.map((popup) => {
        const titleId = `home-publication-popup-title-${popup.id}`;

        return (
          <article
            key={popup.id}
            role="dialog"
            aria-modal="false"
            aria-labelledby={titleId}
            className="relative grid max-h-[calc(100vh-2.5rem)] w-[240px] shrink-0 grid-rows-[auto_minmax(0,1fr)_auto] gap-2 overflow-hidden rounded-lg border bg-background p-3"
          >
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="absolute right-1 top-1 z-10 h-6 w-6"
              aria-label={t('home.publicationPopup.close')}
              onClick={() => closePopup(popup.id)}
            >
              <X aria-hidden="true" />
            </Button>

            <header className="space-y-1 pr-5">
              <h2 id={titleId} className="text-sm font-semibold leading-snug">
                {popup.title}
              </h2>
              <p className="text-xs text-muted-foreground">
                {t('home.publicationPopup.description')}
              </p>
            </header>

            <a
              href={popup.linkUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-0 items-center justify-center overflow-hidden rounded-md border bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              aria-label={`${popup.title} ${t('home.publicationPopup.openLink')}`}
            >
              <CmsImage
                src={popup.imageUrl}
                alt={`${popup.title} ${t('home.publicationPopup.firstPage')}`}
                width={1200}
                height={1697}
                className="max-h-[46vh] w-auto max-w-full object-contain"
              />
            </a>

            <footer className="flex flex-col-reverse gap-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 w-full px-2 text-xs"
                onClick={() => dismissToday(popup.id)}
              >
                {t('home.publicationPopup.dismissToday')}
              </Button>
              <Button asChild size="sm" className="h-7 w-full px-2 text-xs">
                <a href={popup.linkUrl} target="_blank" rel="noopener noreferrer">
                  {t('home.publicationPopup.openLink')}
                  <ExternalLink aria-hidden="true" />
                </a>
              </Button>
            </footer>
          </article>
        );
      })}
    </div>
  );
}
