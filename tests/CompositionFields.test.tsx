import { expect, it } from 'vitest';
import { orderCompositionFields } from '@/components/pages/simulation/simulation2/useCompositionFields';
import { thicknessDownloadName } from '@/components/simulation/interface-thickness/thicknessDownloads';

const input = (si: string, mg: string) => Object.entries({NABT: '3', AB1: 'Al', AB2: "'Si'", WF2: si, AB3: 'MG', WF3: mg})
  .map(([inputName, value]) => ({inputName, value}));

it('orders element slots by the selected input without moving other fields or changing the catalog', () => {
  const fields = ['TEMP', 'MG', 'RP2', 'SI', 'AL'];
  expect(orderCompositionFields(fields, input('10%', '1.0D-2'))).toEqual(['TEMP', 'AL', 'RP2', 'SI', 'MG']);
  expect(orderCompositionFields(['MG','SI'], input('0.10','0.01'))).toEqual(['SI','MG']);
  expect(orderCompositionFields(['SI','MG'], input('0.01','0.10'))).toEqual(['MG','SI']);
  expect(fields).toEqual(['TEMP', 'MG', 'RP2', 'SI', 'AL']);
});

it('keeps original order when equal, incomplete or invalid', () => {
  for (const values of [input('1%', '1%'), input('1%', ''), input('70%', '60%'), []]) {
    expect(orderCompositionFields(['MG','SI'], values)).toEqual(['MG','SI']);
  }
});

it('names downloads per session, preserving safe Unicode names and limiting the final UTF-8 length', () => {
  for (const name of ['Al-10Si-1.0Mg_case4', '테스트 3차']) {
    expect(thicknessDownloadName('points.csv', name)).toBe(name + '_interface_thickness_by_point.csv');
    expect(thicknessDownloadName('thickness_vs_frame.png', name)).toBe(name + '_thickness_vs_frame.png');
  }
  expect(thicknessDownloadName('summary.json', 'A/B')).toBe('A_B_summary.json');
  expect(new TextEncoder().encode(thicknessDownloadName('points.csv', '가'.repeat(100))).length).toBeLessThanOrEqual(255);
});
