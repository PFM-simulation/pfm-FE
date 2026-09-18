import { describe, expect, it } from 'vitest';
import { readHomeCapabilities } from '@/lib/homeCapabilities';

describe('home capability identities', () => {
  it('gives the four object-ID CMS cards distinct identities that survive JSON refetches', () => {
    const items = ['PFM', 'CALPHAD', 'HPC', 'AI'].map(title => ({ id: {}, title }));
    const cards = readHomeCapabilities(items);
    expect(new Set(cards.map(card => card.viewId)).size).toBe(4);
    expect(cards.map(card => card.viewId)).toEqual(readHomeCapabilities(JSON.parse(JSON.stringify(items))).map(card => card.viewId));
    for (const card of cards) {
      expect(cards.find(candidate => candidate.viewId === card.viewId)?.title).toBe(card.title);
    }
  });

  it('isolates duplicate, missing, mixed-type and invalid IDs', () => {
    const ids = [1, 1, '1', '1', null, undefined, {}, {}, [], '', NaN, Infinity, 'position-4'];
    const cards = readHomeCapabilities(ids.map(id => ({ id })));
    expect(new Set(cards.map(card => card.viewId)).size).toBe(ids.length);
  });

  it('preserves valid identity across reordered items and leaves CMS content untouched', () => {
    const items = [{ id: 'pfm', title: 'PFM', title_ko: '상장 모델', bgImage_asset_id: 4 }, { id: 2, title: 'CALPHAD' }];
    const before = JSON.stringify(items);
    const cards = readHomeCapabilities(items);
    const reordered = readHomeCapabilities([...items].reverse());
    expect(reordered[1].viewId).toBe(cards[0].viewId);
    expect(cards[0]).toMatchObject(items[0]);
    expect(JSON.stringify(items)).toBe(before);
    expect(items[0]).not.toHaveProperty('viewId');
  });

  it('ignores non-record values at the CMS boundary', () => {
    expect(readHomeCapabilities(null)).toEqual([]);
    expect(readHomeCapabilities({})).toEqual([]);
    expect(readHomeCapabilities([null, 'bad', [], { title: 'PFM' }])).toHaveLength(1);
  });
});
