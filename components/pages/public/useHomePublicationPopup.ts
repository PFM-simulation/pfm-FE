'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useAllCmsRecordsQuery } from '@/hooks/useCmsQueries';
import {
  enrichPublicationPopups, selectPublicationPopups,
  type CmsPublicationPopupData, type PopupPublicationMetadata,
} from '@/lib/cmsPublicationPopups';
import { prependHomeResearchReports, type HomeResearchPopup } from '@/lib/homeResearchReports';
import {
  getMillisecondsUntilNextLocalDay, isHomePublicationPopupDismissedToday,
  readResearchSuppressions, suppressResearchPopups,
  type ResearchSuppression, type ResearchSuppressionDays,
} from './homePublicationPopupStorage';

interface ResearchCarouselController {
  popups: HomeResearchPopup[];
  activeIndex: number;
  isDesktop: boolean;
  selectPaper: (index: number) => void;
  close: () => void;
  suppress: (days: ResearchSuppressionDays) => void;
}

/** Own query, exact-paper suppression, and manual carousel state independently of presentation. */
export function useHomePublicationPopup(): ResearchCarouselController {
  const [isDesktop, setIsDesktop] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [closedIds, setClosedIds] = useState<HomeResearchPopup['id'][]>([]);
  const [suppressions, setSuppressions] = useState<ResearchSuppression[]>([]);
  const memorySuppressions = useRef<ResearchSuppression[]>([]);
  const [clock, setClock] = useState(0);
  const [selectedId, setSelectedId] = useState<HomeResearchPopup['id'] | null>(null);
  const popupQuery = useAllCmsRecordsQuery<CmsPublicationPopupData>('popups', { active: true });
  const basePopups = useMemo(() => selectPublicationPopups(popupQuery.data ?? []), [popupQuery.data]);
  const publicationQuery = useAllCmsRecordsQuery<PopupPublicationMetadata>('publications', {}, basePopups.length > 0);
  const allPopups = useMemo(
    () => prependHomeResearchReports(enrichPublicationPopups(basePopups, publicationQuery.data ?? [])),
    [basePopups, publicationQuery.data],
  );

  useEffect(() => {
    const media = window.matchMedia('(min-width: 1024px)');
    const syncLayout = () => setIsDesktop(media.matches);
    syncLayout();
    media.addEventListener('change', syncLayout);
    setSuppressions(readResearchSuppressions());
    setClock(Date.now());
    setIsReady(true);
    const syncStorage = () => {
      setSuppressions([...readResearchSuppressions(), ...memorySuppressions.current]);
      setClock(Date.now());
    };
    window.addEventListener('storage', syncStorage);
    window.addEventListener('focus', syncStorage);
    return () => {
      media.removeEventListener('change', syncLayout);
      window.removeEventListener('storage', syncStorage);
      window.removeEventListener('focus', syncStorage);
    };
  }, []);

  useEffect(() => {
    const nextExpiry = Math.min(
      Date.now() + getMillisecondsUntilNextLocalDay(),
      ...suppressions.filter(entry => entry.expiresAt > Date.now()).map(entry => entry.expiresAt),
    );
    const timer = window.setTimeout(() => setClock(Date.now()), Math.max(1, nextExpiry - Date.now()));
    return () => window.clearTimeout(timer);
  }, [suppressions, clock]);

  const popups = useMemo(() => isReady ? allPopups.filter(popup => (
    !closedIds.includes(popup.id)
    && !isHomePublicationPopupDismissedToday(popup.id)
    && !suppressions.some(entry => entry.id === popup.id && entry.revision === popup.revision && entry.expiresAt > clock)
  )) : [], [allPopups, closedIds, suppressions, isReady, clock]);
  const selectedIndex = popups.findIndex(popup => popup.id === selectedId);

  return {
    popups,
    activeIndex: Math.max(0, selectedIndex),
    isDesktop,
    selectPaper: index => setSelectedId(popups[index]?.id ?? null),
    close: () => setClosedIds(current => [...new Set([...current, ...popups.map(popup => popup.id)])]),
    suppress: days => {
      const entries = suppressResearchPopups(popups, days);
      const persisted = readResearchSuppressions();
      memorySuppressions.current = entries.filter(entry => !persisted.some(saved => (
        saved.id === entry.id && saved.revision === entry.revision && saved.expiresAt === entry.expiresAt
      )));
      setSuppressions(entries);
      setClock(Date.now());
    },
  };
}
