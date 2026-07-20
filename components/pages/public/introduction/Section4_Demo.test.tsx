import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { Section4_Demo } from './Section4_Demo';

const mocks = vi.hoisted(() => ({
  context: vi.fn(() => ({ revert: vi.fn() })),
  registerPlugin: vi.fn(),
}));

vi.mock('@/hooks/use-prefers-reduced-motion', () => ({
  usePrefersReducedMotion: () => true,
}));

vi.mock('@/components/reactbits/GradientText', () => ({
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock('gsap', () => ({
  gsap: {
    context: mocks.context,
    registerPlugin: mocks.registerPlugin,
    to: vi.fn(),
  },
}));

vi.mock('gsap/ScrollTrigger', () => ({ ScrollTrigger: {} }));

describe('Section4_Demo reduced motion', () => {
  beforeEach(() => {
    mocks.context.mockClear();
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
  });

  it('uses a static, user-controlled video instead of scroll scrubbing', () => {
    const { container } = render(
      <Section4_Demo
        title="Simulation demos"
        description="Scientific visualization examples"
        items={[{ title: 'Grain growth', videoUrl: '/grain-growth.mp4' }]}
      />,
    );

    const video = screen.getByLabelText('Grain growth demonstration video');
    expect(video).toHaveAttribute('controls');
    expect(video).toHaveAttribute('preload', 'metadata');
    expect(Array.from(container.querySelectorAll('div'))
      .some((element) => element.classList.contains('h-[200vh]'))).toBe(false);
    expect(mocks.context).not.toHaveBeenCalled();
  });
});
