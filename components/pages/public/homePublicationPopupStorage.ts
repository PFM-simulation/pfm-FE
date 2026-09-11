const HOME_PUBLICATION_POPUP_DISMISSAL_KEY = 'pfm-home-publication-popup-dismissal-v1';

interface HomePublicationPopupDismissal {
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

function readDismissal(): HomePublicationPopupDismissal | null {
  if (typeof window === 'undefined') return null;

  try {
    const rawValue = window.localStorage.getItem(HOME_PUBLICATION_POPUP_DISMISSAL_KEY);
    if (!rawValue) return null;

    const value = JSON.parse(rawValue) as Partial<HomePublicationPopupDismissal>;
    if (
      value.version !== 1
      || typeof value.popupId !== 'number'
      || !Number.isSafeInteger(value.popupId)
      || value.popupId <= 0
      || typeof value.dismissedLocalDate !== 'string'
      || !/^\d{4}-\d{2}-\d{2}$/.test(value.dismissedLocalDate)
    ) {
      return null;
    }

    return value as HomePublicationPopupDismissal;
  } catch {
    return null;
  }
}

/** Returns whether this exact popup was dismissed on the visitor's current local date. */
export function isHomePublicationPopupDismissedToday(popupId: number): boolean {
  const dismissal = readDismissal();

  return dismissal?.popupId === popupId
    && dismissal.dismissedLocalDate === getLocalDateKey(new Date());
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

/** Persists a dismissal until the visitor's next local calendar day. */
export function dismissHomePublicationPopupToday(popupId: number): void {
  if (typeof window === 'undefined') return;

  const dismissal: HomePublicationPopupDismissal = {
    version: 1,
    popupId,
    dismissedLocalDate: getLocalDateKey(new Date()),
  };

  try {
    window.localStorage.setItem(
      HOME_PUBLICATION_POPUP_DISMISSAL_KEY,
      JSON.stringify(dismissal),
    );
  } catch {
    // Storage failure must not prevent the visitor from closing the current popup.
  }
}
