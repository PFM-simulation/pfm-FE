import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { VtkViewerToolbar } from './VtkViewerToolbar';

describe('VtkViewerToolbar', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('discloses advanced mobile controls with accessible relationships', () => {
    render(
      <VtkViewerToolbar
        ariaLabel="VTK viewer controls"
        showAdvancedLabel="Show advanced controls"
        hideAdvancedLabel="Hide advanced controls"
      >
        {({ advancedControlClassName, controlIds, mobileDisclosure }) => (
          <>
            <button type="button">Previous</button>
            {mobileDisclosure}
            {Object.values(controlIds).map(controlId => (
              <div key={controlId} id={controlId} className={advancedControlClassName}>
                Advanced control
              </div>
            ))}
          </>
        )}
      </VtkViewerToolbar>,
    );

    expect(screen.getByRole('group', { name: 'VTK viewer controls' })).toHaveClass(
      'flex-wrap',
      'overflow-x-hidden',
    );

    const showButton = screen.getByRole('button', { name: 'Show advanced controls' });
    expect(showButton).toHaveAttribute('aria-expanded', 'false');
    expect(showButton).toHaveAttribute('data-vtk-advanced-disclosure', 'true');
    expect(showButton).toHaveClass(
      'h-11',
      'w-11',
      'sm:hidden',
      '[@media(max-height:600px)_and_(orientation:landscape)]:!flex',
    );

    const controlledIds = showButton.getAttribute('aria-controls')?.split(' ') ?? [];
    expect(controlledIds).toHaveLength(5);
    controlledIds.forEach(controlId => {
      expect(document.getElementById(controlId)).toHaveClass(
        'max-sm:hidden',
        '[@media(max-height:600px)_and_(orientation:landscape)]:!hidden',
      );
    });

    fireEvent.click(showButton);

    const hideButton = screen.getByRole('button', { name: 'Hide advanced controls' });
    expect(hideButton).toHaveAttribute('aria-expanded', 'true');
    controlledIds.forEach(controlId => {
      expect(document.getElementById(controlId)).not.toHaveClass('max-sm:hidden');
    });
  });

  it('restores focus when a desktop-only control becomes hidden in a compact layout', () => {
    let mediaChangeListener: ((event: MediaQueryListEvent) => void) | null = null;
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({
      matches: false,
      media: '(max-width: 639px), (max-height: 600px) and (orientation: landscape)',
      onchange: null,
      addEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => {
        mediaChangeListener = listener;
      },
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));

    render(
      <VtkViewerToolbar
        ariaLabel="VTK viewer controls"
        showAdvancedLabel="Show advanced controls"
        hideAdvancedLabel="Hide advanced controls"
      >
        {({ advancedControlClassName, controlIds, mobileDisclosure }) => (
          <>
            {mobileDisclosure}
            <div id={controlIds.settings} className={advancedControlClassName}>
              <button type="button">Render mode</button>
            </div>
          </>
        )}
      </VtkViewerToolbar>,
    );

    screen.getByRole('button', { name: 'Render mode' }).focus();
    act(() => {
      mediaChangeListener?.({
        matches: true,
        media: '(max-width: 639px), (max-height: 600px) and (orientation: landscape)',
      } as MediaQueryListEvent);
    });

    expect(window.matchMedia).toHaveBeenCalledWith(
      '(max-width: 639px), (max-height: 600px) and (orientation: landscape)',
    );
    expect(screen.getByRole('button', { name: 'Show advanced controls' })).toHaveFocus();
  });
});
