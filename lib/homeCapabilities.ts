import { isCmsRecord, type LocalizedCmsRecord } from './cmsUtils';

export interface HomeCapabilityViewModel extends LocalizedCmsRecord {
  viewId: string;
  title: string;
}

/** CMS page IDs are unvalidated JSON; only this unique UI identity drives card selection and shared layout. */
export function readHomeCapabilities(value: unknown): HomeCapabilityViewModel[] {
  if (!Array.isArray(value)) return [];
  const occurrences = new Map<string, number>();

  return value.filter(isCmsRecord).map((item, index) => {
    const id = item.id;
    const identity = typeof id === 'string' && id.trim()
      ? `string-${encodeURIComponent(id.trim())}`
      : typeof id === 'number' && Number.isFinite(id)
        ? `number-${id}`
        : `position-${index}`;
    const occurrence = occurrences.get(identity) ?? 0;
    occurrences.set(identity, occurrence + 1);

    return {
      ...item,
      viewId: `${identity}-${occurrence}`,
      title: typeof item.title === 'string' ? item.title : '',
    };
  });
}
