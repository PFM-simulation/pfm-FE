import { render, screen } from '@testing-library/react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { Slider } from './slider';

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', class ResizeObserverMock {
    observe() {}
    disconnect() {}
    unobserve() {}
  });
});

afterAll(() => {
  vi.unstubAllGlobals();
});

describe('Slider', () => {
  it('forwards the root accessible label to its interactive thumb', () => {
    render(<Slider aria-label="Timestep" defaultValue={[0]} min={0} max={2} />);

    expect(screen.getByRole('slider', { name: 'Timestep' })).toBeInTheDocument();
  });
});
