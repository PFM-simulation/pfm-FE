import { beforeEach, describe, expect, it, vi, afterEach } from 'vitest';
import { enrichPublicationPopups, selectPublicationPopups } from '@/lib/cmsPublicationPopups';
import {
  isHomePublicationPopupDismissedToday, readResearchSuppressions, suppressResearchPopups,
  readResearchPopupPosition,
} from '@/components/pages/public/homePublicationPopupStorage';

beforeEach(() => { localStorage.clear(); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe('Research popup contracts', () => {
  const records = [1, 2, 3].map(id => ({ id, resource: 'popups' as const, created_at: '2026-09-14',
    updated_at: `revision-${id}`, title: `Paper ${id}`, image_asset_id: id, link_url: `https://example.org/${id}`, is_active: 1 as const }));

  it('preserves active filtering, safe links, and deterministic newest-first ordering', () => {
    const popups = selectPublicationPopups([...records, { ...records[0], id: 4, link_url: 'javascript:alert(1)' },
      { ...records[0], id: 5, is_active: false }, { ...records[0], id: 6, image_asset_id: 0 }]);
    expect(popups.map(popup => popup.id)).toEqual([3, 2, 1]);
    expect(popups[0].revision).toBe('revision-3');
    expect(popups[0].linkUrl).toBe('https://example.org/3');
  });

  it('enriches only unambiguous matches and never rewrites the popup destination', () => {
    const popups = selectPublicationPopups(records);
    const enriched = enrichPublicationPopups(popups, [
      { title: 'Other title', doi_link: popups[0].linkUrl, journal: 'Acta', year: 2026, abstract: '<p>Research &amp; results</p>' },
      { title: 'Paper 2', journal: 'Duplicate A' }, { title: 'Paper 2', journal: 'Duplicate B' },
    ]);
    expect(enriched[0]).toMatchObject({ journal: 'Acta', year: 2026, summary: 'Research & results', linkUrl: popups[0].linkUrl });
    expect(enriched[1].journal).toBeNull();
    expect(enriched[2].year).toBeNull();
  });

  it('expires today at local midnight and a week after seven local calendar days', () => {
    const now = new Date(2026, 8, 14, 15);
    expect(suppressResearchPopups([{ id: 1, revision: 'a' }], 1, now)[0].expiresAt).toBe(new Date(2026, 8, 15).getTime());
    const entries = suppressResearchPopups([{ id: 2, revision: 'b' }], 7, now);
    expect(entries).toHaveLength(2);
    expect(entries[1].expiresAt).toBe(new Date(2026, 8, 21).getTime());
    expect(readResearchSuppressions(new Date(2026, 8, 21).getTime())).toEqual([]);
  });

  it('keeps legacy today dismissals and ignores malformed storage', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 8, 14, 15));
    localStorage.setItem('pfm-home-publication-popup-dismissals-v2', JSON.stringify({ version: 2, popupIds: [1], dismissedLocalDate: '2026-09-14' }));
    expect(isHomePublicationPopupDismissedToday(1)).toBe(true);
    expect(isHomePublicationPopupDismissedToday(2)).toBe(false);
    localStorage.setItem('pfm-home-publication-popup-dismissals-v3', '{broken');
    expect(readResearchSuppressions()).toEqual([]);
    localStorage.setItem('pfm-home-publication-popup-position-v1', JSON.stringify({ version: 1, x: '20', y: 80 }));
    expect(readResearchPopupPosition()).toBeNull();
  });

  it('returns in-memory suppression even if storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    expect(suppressResearchPopups([{ id: 1, revision: 'new' }], 7)).toHaveLength(1);
  });
});
