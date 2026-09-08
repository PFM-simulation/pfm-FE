import { StrictMode } from 'react';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AssistantPendingText } from '@/components/pages/simulation/simulation2/AssistantPendingText';
import { LanguageProvider, useLanguage } from '@/components/providers/LanguageProvider';

vi.mock('next/navigation', () => ({ usePathname: () => '/simulation2' }));

const expectedPhrases = [
  '요청을 확인하고 있습니다',
  '내용을 살펴보고 있습니다',
  '관련 정보를 확인하고 있습니다',
  '필요한 내용을 정리하고 있습니다',
  '내용을 검토하고 있습니다',
  '조금 더 확인하고 있습니다',
  '요청에 맞게 내용을 구성하고 있습니다',
  '답변에 필요한 내용을 준비하고 있습니다',
  '응답을 구성하고 있습니다',
  '답변을 준비하고 있습니다',
];

const phrase = () => document.querySelector('[data-chat-pending-phrase]')!;
const dots = () => document.querySelector('[data-chat-pending-dots]')!;
const advance = (milliseconds: number) => act(() => vi.advanceTimersByTime(milliseconds));

beforeEach(() => vi.useFakeTimers());
afterEach(() => { cleanup(); vi.useRealTimers(); localStorage.clear(); });

it('starts with the required first phrase and one dot', () => {
  render(<AssistantPendingText />);
  expect(phrase().textContent).toBe(expectedPhrases[0]);
  expect(dots().textContent).toBe('.');
  expect(vi.getTimerCount()).toBe(2);
});

it('rotates all ten neutral phrases every four seconds without consecutive duplicates', () => {
  render(<AssistantPendingText />);
  let previousPhrase = phrase().textContent;
  for (let index = 1; index <= 20; index += 1) {
    advance(4000);
    expect(phrase().textContent).toBe(expectedPhrases[index % expectedPhrases.length]);
    expect(phrase().textContent).not.toBe(previousPhrase);
    previousPhrase = phrase().textContent;
  }
});

it('cycles dots independently at 450ms without restarting the phrase animation', () => {
  render(<AssistantPendingText />);
  const firstPhraseElement = phrase();
  advance(449);
  expect(dots().textContent).toBe('.');
  advance(1);
  expect(dots().textContent).toBe('..');
  expect(phrase()).toBe(firstPhraseElement);
  advance(450);
  expect(dots().textContent).toBe('...');
  advance(450);
  expect(dots().textContent).toBe('.');
  advance(2649);
  expect(phrase().textContent).toBe(expectedPhrases[0]);
  expect(dots().textContent).toBe('...');
  advance(1);
  expect(phrase().textContent).toBe(expectedPhrases[1]);
  expect(phrase()).not.toBe(firstPhraseElement);
  expect(dots().textContent).toBe('...');
  advance(50);
  expect(dots().textContent).toBe('.');
});

it('cleans both timers when pending ends and restarts from the first phrase next time', () => {
  const view = render(<AssistantPendingText />);
  advance(8500);
  view.rerender(<></>);
  expect(vi.getTimerCount()).toBe(0);
  advance(20000);
  expect(document.querySelector('[data-chat-pending-text]')).toBeNull();
  view.rerender(<AssistantPendingText />);
  expect(phrase().textContent).toBe(expectedPhrases[0]);
  expect(dots().textContent).toBe('.');
  view.unmount();
  expect(vi.getTimerCount()).toBe(0);
});

it('does not duplicate timers under StrictMode', () => {
  const view = render(<StrictMode><AssistantPendingText /></StrictMode>);
  expect(vi.getTimerCount()).toBe(2);
  advance(4000);
  expect(phrase().textContent).toBe(expectedPhrases[1]);
  view.unmount();
  expect(vi.getTimerCount()).toBe(0);
});

it('keeps the accessible status stable while decorative text changes', () => {
  const view = render(<AssistantPendingText />);
  expect(phrase().closest('[aria-hidden="true"]')).not.toBeNull();
  expect(dots().closest('[aria-hidden="true"]')).not.toBeNull();
  expect(view.container.querySelector('.sr-only')?.textContent).toBe('답변 처리 중');
  advance(8000);
  expect(view.container.querySelector('.sr-only')?.textContent).toBe('답변 처리 중');
});

it('uses the current UI language without resetting the pending sequence', () => {
  function LanguageControl() {
    const { setLanguage } = useLanguage();
    return <button onClick={() => setLanguage('en')}>English</button>;
  }
  const view = render(<LanguageProvider><LanguageControl /><AssistantPendingText /></LanguageProvider>);
  expect(phrase().textContent).toBe(expectedPhrases[0]);
  fireEvent.click(view.getByText('English'));
  expect(phrase().textContent).toBe('Checking your request');
  advance(4000);
  expect(phrase().textContent).toBe('Looking over the details');
  expect(vi.getTimerCount()).toBe(2);
});
