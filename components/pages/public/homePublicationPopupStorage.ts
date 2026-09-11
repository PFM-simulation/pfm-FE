const HOME_PUBLICATION_POPUP_DISMISSALS_KEY = 'pfm-home-publication-popup-dismissals-v2';
const LEGACY_HOME_PUBLICATION_POPUP_DISMISSAL_KEY = 'pfm-home-publication-popup-dismissal-v1';

interface HomePublicationPopupDismissals {
  version: 2;
  popupIds: number[];
  dismissedLocalDate: string;
}

interface LegacyHomePublicationPopupDismissal {
  version: 1;
  popupId: number;
  dismissedLocalDate: string;
}

function getLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

function isValidPopupId(value: unknown): value is number {
  return typeof value === 'number'
    && Number.isSafeInteger(value)
    && value > 0;
}

function isValidLocalDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function readDismissals(): HomePublicationPopupDismissals | null {
  if (typeof window === 'undefined') return null;

  try {
    const rawValue = window.localStorage.getItem(HOME_PUBLICATION_POPUP_DISMISSALS_KEY);
    if (!rawValue) return null;

    const value = JSON.parse(rawValue) as Partial<HomePublicationPopupDismissals>;
    if (
      value.version !== 2
      || !Array.isArray(value.popupIds)
      || !value.popupIds.every(isValidPopupId)
      || !isValidLocalDate(value.dismissedLocalDate)
    ) {
      return null;
    }

    return {
      version: 2,
      popupIds: [...new Set(value.popupIds)],
      dismissedLocalDate: value.dismissedLocalDate,
    };
  } catch {
    return null;
  }
}

function readLegacyDismissal(): LegacyHomePublicationPopupDismissal | null {
  if (typeof window === 'undefined') return null;

  try {
    const rawValue = window.localStorage.getItem(LEGACY_HOME_PUBLICATION_POPUP_DISMISSAL_KEY);
    if (!rawValue) return null;

    const value = JSON.parse(rawValue) as Partial<LegacyHomePublicationPopupDismissal>;
    if (
      value.version !== 1
      || !isValidPopupId(value.popupId)
      || !isValidLocalDate(value.dismissedLocalDate)
    ) {
      return null;
    }

    return value as LegacyHomePublicationPopupDismissal;
  } catch {
    return null;
  }
}

function getDismissedPopupIdsForDate(localDate: string): number[] {
  const currentDismissals = readDismissals();
  const popupIds = currentDismissals?.dismissedLocalDate === localDate
    ? currentDismissals.popupIds
    : [];
  const legacyDismissal = readLegacyDismissal();

  if (
    legacyDismissal?.dismissedLocalDate === localDate
    && !popupIds.includes(legacyDismissal.popupId)
  ) {
    return [...popupIds, legacyDismissal.popupId];
  }

  return popupIds;
}

/** Returns whether this exact popup was dismissed on the visitor's current local date. */
export function isHomePublicationPopupDismissedToday(popupId: number): boolean {
  return getDismissedPopupIdsForDate(getLocalDateKey(new Date())).includes(popupId);
}

/** Returns the delay until the visitor's next local calendar day. */
export function getMillisecondsUntilNextLocalDay(now = new Date()): number {
  const nextLocalDay = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
  );

  return Math.max(1, nextLocalDay.getTime() - now.getTime());
}

/** Adds one popup to today's dismissal set without hiding its active siblings. */
export function dismissHomePublicationPopupToday(popupId: number): void {
  if (typeof window === 'undefined') return;

  const dismissedLocalDate = getLocalDateKey(new Date());
  const popupIds = getDismissedPopupIdsForDate(dismissedLocalDate);
  const dismissals: HomePublicationPopupDismissals = {
    version: 2,
    popupIds: popupIds.includes(popupId) ? popupIds : [...popupIds, popupId],
    dismissedLocalDate,
  };

  try {
    window.localStorage.setItem(
      HOME_PUBLICATION_POPUP_DISMISSALS_KEY,
      JSON.stringify(dismissals),
    );
  } catch {
    // Storage failure must not prevent the visitor from closing the current popup.
  }
}
