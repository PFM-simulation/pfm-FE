'use client';

import { useEffect, useMemo, useState } from 'react';
import { ExternalLink } from 'lucide-react';

import { CmsImage } from '@/components/cms/CmsImage';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useAllCmsRecordsQuery } from '@/hooks/useCmsQueries';
import {
  type CmsPublicationPopupData,
  selectLatestPublicationPopup,
} from '@/lib/cmsPublicationPopups';
import {
  dismissHomePublicationPopupToday,
  getMillisecondsUntilNextLocalDay,
  isHomePublicationPopupDismissedToday,
} from './homePublicationPopupStorage';

const DESKTOP_POPUP_MEDIA_QUERY = '(min-width: 1024px)';

/** Owns the desktop-only public popup lifecycle and dismissal interaction. */
export function HomePublicationPopup() {
  const { t } = useLanguage();
  const [isDesktop, setIsDesktop] = useState(false);
  const [closedPopupId, setClosedPopupId] = useState<number | null>(null);
  const [dismissalState, setDismissalState] = useState<{
    popupId: number;
    isDismissed: boolean;
  } | null>(null);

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
  const popup = useMemo(
    () => selectLatestPublicationPopup(popupsQuery.data ?? []),
    [popupsQuery.data],
  );

  useEffect(() => {
    if (!popup) {
      setDismissalState(null);
      return;
    }

    setDismissalState({
      popupId: popup.id,
      isDismissed: isHomePublicationPopupDismissedToday(popup.id),
    });
  }, [popup]);

  useEffect(() => {
    if (!dismissalState?.isDismissed) return undefined;

    const timerId = window.setTimeout(() => {
      setDismissalState(current => current
        ? { ...current, isDismissed: false }
        : current);
    }, getMillisecondsUntilNextLocalDay());

    return () => window.clearTimeout(timerId);
  }, [dismissalState]);

  if (!isDesktop || !popup || dismissalState?.popupId !== popup.id) return null;

  const isOpen = closedPopupId !== popup.id && !dismissalState.isDismissed;
  const closePopup = () => setClosedPopupId(popup.id);
  const dismissToday = () => {
    dismissHomePublicationPopupToday(popup.id);
    setDismissalState({ popupId: popup.id, isDismissed: true });
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && closePopup()}>
      <DialogContent className="hidden max-h-[92vh] w-[min(82vw,720px)] max-w-none grid-rows-[auto_minmax(0,1fr)_auto] gap-3 overflow-hidden p-5 lg:grid">
        <DialogHeader className="pr-8">
          <DialogTitle className="text-xl leading-snug">{popup.title}</DialogTitle>
          <DialogDescription>{t('home.publicationPopup.description')}</DialogDescription>
        </DialogHeader>

        <a
          href={popup.linkUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex min-h-0 items-center justify-center overflow-hidden rounded-md border bg-white shadow-inner focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          aria-label={`${popup.title} ${t('home.publicationPopup.openLink')}`}
        >
          <CmsImage
            src={popup.imageUrl}
            alt={`${popup.title} ${t('home.publicationPopup.firstPage')}`}
            width={1200}
            height={1697}
            className="max-h-[68vh] w-auto max-w-full object-contain"
          />
        </a>

        <DialogFooter className="items-center sm:justify-between sm:space-x-0">
          <Button type="button" variant="ghost" onClick={dismissToday}>
            {t('home.publicationPopup.dismissToday')}
          </Button>
          <Button asChild>
            <a href={popup.linkUrl} target="_blank" rel="noopener noreferrer">
              {t('home.publicationPopup.openLink')}
              <ExternalLink aria-hidden="true" />
            </a>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
