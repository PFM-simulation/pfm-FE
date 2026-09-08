import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { PublicPageTransition } from '@/components/public-site/PublicPageTransition';
import { ScrollAnimation } from '@/components/public-site/ScrollAnimation';

const environment = vi.hoisted(() => ({ pathname: '/contact', reduced: false }));
vi.mock('next/navigation', () => ({ usePathname: () => environment.pathname }));
vi.mock('@/hooks/use-prefers-reduced-motion', () => ({
  REDUCED_MOTION_MEDIA_QUERY: '(prefers-reduced-motion: reduce)',
  usePrefersReducedMotion: () => environment.reduced,
}));

const cancel = vi.fn();
const animate = vi.fn(() => ({ cancel }));
let intersect: IntersectionObserverCallback;
const disconnect = vi.fn();

beforeEach(() => {
  environment.pathname = '/contact';
  environment.reduced = false;
  vi.clearAllMocks();
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback: IntersectionObserverCallback) { intersect = callback; }
    observe() {}
    disconnect = disconnect;
  });
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false })));
  Object.defineProperty(Element.prototype, 'animate', { configurable: true, value: animate });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  delete Element.prototype.animate;
});

function Draft() {
  const [value, setValue] = useState('');
  return <input aria-label="Draft" value={value} onChange={(event) => setValue(event.target.value)} />;
}

describe('Public page transitions', () => {
  it('preserves the existing main and draft state across navigation and only animates public destinations', () => {
    const view = render(<PublicPageTransition><Draft /></PublicPageTransition>);
    const main = view.container.querySelector('main');
    fireEvent.change(screen.getByLabelText('Draft'), { target: { value: 'Keep my work' } });
    expect(animate).not.toHaveBeenCalled();

    environment.pathname = '/people/members';
    view.rerender(<PublicPageTransition><Draft /></PublicPageTransition>);
    expect(animate).toHaveBeenCalledTimes(1);
    expect(view.container.querySelector('main')).toBe(main);
    expect((screen.getByLabelText('Draft') as HTMLInputElement).value).toBe('Keep my work');

    for (const pathname of ['/simulation2', '/simulation2/experiments', '/pfm_chat/login', '/cmsl20043', '/board/news/1/edit', '/viewer']) {
      environment.pathname = pathname;
      view.rerender(<PublicPageTransition><Draft /></PublicPageTransition>);
      expect(animate).toHaveBeenCalledTimes(1);
      expect(main.hasAttribute('data-public-page')).toBe(false);
    }
    expect(cancel).toHaveBeenCalled();
  });

  it('cancels an active transition when reduced motion is enabled', () => {
    const view = render(<PublicPageTransition>Content</PublicPageTransition>);
    environment.pathname = '/publications';
    view.rerender(<PublicPageTransition>Content</PublicPageTransition>);
    expect(animate).toHaveBeenCalledTimes(1);
    environment.reduced = true;
    view.rerender(<PublicPageTransition>Content</PublicPageTransition>);
    expect(cancel).toHaveBeenCalled();
    environment.pathname = '/contact';
    view.rerender(<PublicPageTransition>Content</PublicPageTransition>);
    expect(animate).toHaveBeenCalledTimes(1);
  });
});

describe('Public content reveal', () => {
  it('keeps content visible when the browser cannot animate', () => {
    delete Element.prototype.animate;
    const { container } = render(<ScrollAnimation>Readable content</ScrollAnimation>);
    expect(screen.getByText('Readable content')).toBeTruthy();
    expect(getComputedStyle(container.firstElementChild).opacity).not.toBe('0');
    expect(animate).not.toHaveBeenCalled();
  });

  it('reveals once and cancels pending motion as soon as its content receives focus', () => {
    render(<ScrollAnimation delay={400}><button>Read details</button></ScrollAnimation>);
    const entry = { isIntersecting: true } as IntersectionObserverEntry;
    intersect([entry], {} as IntersectionObserver);
    expect(animate).toHaveBeenCalledTimes(1);
    expect(disconnect).toHaveBeenCalled();
    fireEvent.focus(screen.getByRole('button'));
    expect(cancel).toHaveBeenCalled();
    intersect([entry], {} as IntersectionObserver);
    expect(animate).toHaveBeenCalledTimes(1);
  });

  it('does not animate when the OS requests reduced motion before hydration', () => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true })));
    render(<ScrollAnimation>Readable immediately</ScrollAnimation>);
    expect(screen.getByText('Readable immediately')).toBeTruthy();
    expect(animate).not.toHaveBeenCalled();
  });
});
