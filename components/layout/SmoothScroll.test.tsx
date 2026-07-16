import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import SmoothScroll from './SmoothScroll';

const mocks = vi.hoisted(() => ({
  reducedMotion: true,
  destroy: vi.fn(),
  on: vi.fn(),
  raf: vi.fn(),
  lenis: vi.fn(),
  tickerAdd: vi.fn(),
  tickerRemove: vi.fn(),
  lagSmoothing: vi.fn(),
}));

vi.mock('@/hooks/use-prefers-reduced-motion', () => ({
  usePrefersReducedMotion: () => mocks.reducedMotion,
}));

vi.mock('@studio-freight/lenis', () => ({
  default: class LenisMock {
    constructor(options: unknown) {
      mocks.lenis(options);
    }

    destroy = mocks.destroy;
    on = mocks.on;
    raf = mocks.raf;
  },
}));

vi.mock('gsap', () => ({
  gsap: {
    ticker: {
      add: mocks.tickerAdd,
      remove: mocks.tickerRemove,
      lagSmoothing: mocks.lagSmoothing,
    },
  },
}));

vi.mock('gsap/ScrollTrigger', () => ({
  ScrollTrigger: { update: vi.fn() },
}));

describe('SmoothScroll reduced motion', () => {
  afterEach(() => {
    mocks.reducedMotion = true;
    vi.clearAllMocks();
  });

  it('tears down smooth scrolling when the preference changes without a reload', () => {
    const { rerender } = render(<SmoothScroll><main>Content</main></SmoothScroll>);
    expect(mocks.lenis).not.toHaveBeenCalled();

    mocks.reducedMotion = false;
    rerender(<SmoothScroll><main>Content</main></SmoothScroll>);
    expect(mocks.lenis).toHaveBeenCalledTimes(1);
    expect(mocks.tickerAdd).toHaveBeenCalledTimes(1);

    mocks.reducedMotion = true;
    rerender(<SmoothScroll><main>Content</main></SmoothScroll>);
    expect(mocks.destroy).toHaveBeenCalledTimes(1);
    expect(mocks.tickerRemove).toHaveBeenCalledTimes(1);
  });
});
