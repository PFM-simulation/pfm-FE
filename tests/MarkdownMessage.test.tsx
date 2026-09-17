import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';

import { LanguageProvider } from '@/components/providers/LanguageProvider';
import { MarkdownMessage } from '@/components/simulation/sessions/MarkdownMessage';

const summary = `## 현재 설정된 파라미터

조회만 수행했으며 값은 변경하지 않았습니다.

| 항목 | 입력 이름 | 설정값 |
| --- | --- | --- |
| 조성 | \`WF2\` | 0.07 (7 wt%) |
| 냉각 속도 | \`COOLRATE\` | -2.0D+02 |
`;

let root: Root | undefined;
let container: HTMLDivElement;

function render(content: string, language: 'ko' | 'en' = 'ko') {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  window.localStorage.setItem('app-language', language);
  container = document.createElement('div');
  document.body.appendChild(container);
  act(() => {
    root = createRoot(container);
    root.render(<LanguageProvider><MarkdownMessage content={content} /></LanguageProvider>);
  });
  return container;
}

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  window.localStorage.clear();
});

describe('dev chat Markdown renderer', () => {
  const histogram = (rows: string) => `#### 값의 분포\n\n| 원본 값 구간 | 표본 수 |\n| --- | ---: |\n${rows}`;

  it('adds a proportional histogram to stored result tables without removing exact values', () => {
    const view = render(histogram('| 0–1 | 10 |\n| 1–2 | 20 |\n| 2–3 | 0 |'));
    const chart = view.querySelector('svg[role="img"]')!;
    expect(chart).not.toBeNull();
    const bars = [...chart.querySelectorAll('rect')];
    expect(bars).toHaveLength(3);
    expect(Number(bars[1].getAttribute('height'))).toBe(2 * Number(bars[0].getAttribute('height')));
    expect(bars[2].getAttribute('height')).toBe('0');
    expect(view.querySelectorAll('tbody tr')).toHaveLength(3);
    expect(chart.querySelector('desc')?.textContent).toContain('표본 30개');
    expect(view.querySelector('script')).toBeNull();
  });

  it('supports negative scientific values and correctly grouped sample counts', () => {
    const view = render(histogram('| -2e-3–-1e-3 | 1,000 |\n| -1e-3–0 | 2,000 |'), 'en');
    expect(view.querySelectorAll('svg rect')).toHaveLength(2);
    expect(view.querySelector('svg desc')?.textContent).toContain('3,000 samples');
    expect(view.textContent).toContain('not phase fraction');
  });

  it('labels constant data explicitly without inventing a value range', () => {
    const view = render(histogram('| 920.782906–920.782906 | 250,000 |'));
    expect(view.querySelectorAll('svg rect')).toHaveLength(1);
    expect(view.textContent).toContain('모든 표본 값이 같습니다');
    expect(view.querySelector('td')?.textContent).toBe('920.782906–920.782906');
  });

  it.each([
    '| 0–1 | -1 |', '| 0–1 | 1.5 |', '| 0–1 | 1,00 |', '| 0–1 | 0 |',
    '| 1–0 | 5 |', '| 0–1 | 2 |\n| 2–3 | 3 |', '| 0–1 | 2 |\n| 0.5–2 | 3 |',
    '| 0–0 | 1 |\n| 0–1 | 2 |', '| 0–1e999 | 1 |', '| 0–1 | 9007199254740992 |',
    '| 0–1 | 9007199254740991 |\n| 1–2 | 1 |',
    '| -1e308–1e308 | 2 |', '| 0–1 | [2](https://example.com) |',
    Array.from({ length: 65 }, (_, index) => `| ${index}–${index + 1} | 1 |`).join('\n'),
  ])('keeps malformed or oversized histogram candidates as ordinary tables (%s)', rows => {
    const view = render(histogram(rows));
    expect(view.querySelector('svg')).toBeNull();
    expect(view.querySelector('table')).not.toBeNull();
  });

  it('renders headings, table columns and exact stored values', () => {
    const view = render(summary);
    expect(view.querySelector('h2')?.textContent).toBe('현재 설정된 파라미터');
    expect(Array.from(view.querySelectorAll('th'), cell => cell.textContent)).toEqual(['항목', '입력 이름', '설정값']);
    expect(view.querySelectorAll('tbody tr')).toHaveLength(2);
    expect(view.querySelector('code')?.textContent).toBe('WF2');
    expect(view.textContent).toContain('-2.0D+02');
    expect(view.textContent).toContain('7 wt%');
  });

  it.each(['ko', 'en'] as const)('provides a localized, focusable scroll region (%s)', language => {
    const view = render(summary, language);
    const region = view.querySelector<HTMLElement>('[role="region"]')!;
    expect(region.getAttribute('aria-label')).toBe(language === 'ko'
      ? '파라미터 및 데이터 표 (가로 스크롤 가능)'
      : 'Parameter and data table (scroll horizontally)');
    expect(region.tabIndex).toBe(0);
    expect(region.className).toContain('overflow-x-auto');
    expect(region.className).toContain('max-w-full');
    expect(region.querySelector('table')?.className).toContain('min-w-[24rem]');
    region.focus();
    expect(document.activeElement).toBe(region);
  });

  it('keeps all configured rows in a large summary', () => {
    const rows = Array.from({ length: 260 }, (_, index) => `| 설정 ${index} | \`FIELD_${index}\` | ${index} |`).join('\n');
    const view = render(`| 항목 | 입력 이름 | 설정값 |\n| --- | --- | --- |\n${rows}`);
    expect(view.querySelectorAll('tbody tr')).toHaveLength(260);
    expect(view.textContent).toContain('FIELD_259');
  });

  it('does not treat escaped data as HTML or extra table columns', () => {
    const view = render('| 항목 | 값 |\n| --- | --- |\n| A\\|B | &lt;img src=x onerror=alert(1)&gt; |');
    expect(view.querySelectorAll('td')).toHaveLength(2);
    expect(view.textContent).toContain('A|B');
    expect(view.querySelector('img')).toBeNull();
  });

  it('blocks raw scripts and unsafe links', () => {
    const view = render('<script>alert(1)</script>\n\n[bad](javascript:alert(1))');
    expect(view.querySelector('script')).toBeNull();
    expect(view.querySelector('a')?.getAttribute('href') ?? '').not.toMatch(/^javascript:/);
  });

  it('leaves empty messages empty', () => {
    expect(render(' ').querySelector('table')).toBeNull();
    expect(container.textContent).toBe('');
  });
});
