import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useIsMobile } from './use-mobile';

const mediaQueryListeners = new Set<(event: Event) => void>();

function setWindowWidth(width: number) {
  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    writable: true,
    value: width,
  });
}

function MobileProbe({
  onRender = () => undefined,
}: {
  onRender?: (value: boolean | undefined) => void;
}) {
  const isMobile = useIsMobile();
  onRender(isMobile);

  return <span>{isMobile === undefined ? 'pending' : String(isMobile)}</span>;
}

describe('useIsMobile', () => {
  beforeEach(() => {
    mediaQueryListeners.clear();
    setWindowWidth(1024);
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn((query: string) => ({
        matches: window.innerWidth < 768,
        media: query,
        onchange: null,
        addEventListener: (_event: string, listener: EventListener) => {
          mediaQueryListeners.add(listener as (event: Event) => void);
        },
        removeEventListener: (_event: string, listener: EventListener) => {
          mediaQueryListeners.delete(listener as (event: Event) => void);
        },
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('keeps a pending state until the viewport is measured', async () => {
    const observedValues: Array<boolean | undefined> = [];

    render(<MobileProbe onRender={(value) => observedValues.push(value)} />);

    expect(observedValues[0]).toBeUndefined();
    await waitFor(() => expect(screen.getByText('false')).toBeInTheDocument());
  });

  it('updates when the media query emits a change event', async () => {
    render(<MobileProbe />);

    await waitFor(() => expect(screen.getByText('false')).toBeInTheDocument());

    act(() => {
      setWindowWidth(390);
      mediaQueryListeners.forEach((listener) => listener(new Event('change')));
    });

    expect(screen.getByText('true')).toBeInTheDocument();
  });
});
