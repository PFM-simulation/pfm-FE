import { afterEach, describe, expect, it, vi } from 'vitest';

import { openFeedbackBoard } from '@/components/pages/simulation/feedback/openFeedbackBoard';
import { MOBILE_WORKBENCH_MEDIA_QUERY } from '@/components/simulation/workbench/preferences/responsiveLayout';

afterEach(() => vi.unstubAllGlobals());

describe('feedback board entry', () => {
  it('opens a separate popup on PC without leaving the current route', () => {
    const navigate = vi.fn();
    const popup = { opener: window } as Window;
    const open = vi.fn(() => popup);
    vi.stubGlobal('matchMedia', vi.fn((query: string) => ({ matches: false, media: query })));
    vi.stubGlobal('open', open);

    openFeedbackBoard(navigate);

    expect(window.matchMedia).toHaveBeenCalledWith(MOBILE_WORKBENCH_MEDIA_QUERY);
    expect(open).toHaveBeenCalledWith('/simulation2/feedback-sheet', '_blank', expect.stringContaining('popup=yes'));
    expect(navigate).not.toHaveBeenCalled();
  });

  it('keeps the existing route navigation on mobile', () => {
    const navigate = vi.fn();
    const open = vi.fn();
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true })));
    vi.stubGlobal('open', open);

    openFeedbackBoard(navigate);

    expect(open).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith('/simulation2/feedback-sheet');
  });

  it('navigates to the board if the browser blocks a PC popup', () => {
    const navigate = vi.fn();
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false })));
    vi.stubGlobal('open', vi.fn(() => null));

    openFeedbackBoard(navigate);

    expect(navigate).toHaveBeenCalledWith('/simulation2/feedback-sheet');
  });
});
