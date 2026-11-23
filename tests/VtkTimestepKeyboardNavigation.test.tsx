import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useVtkTimestepKeyboardNavigation } from '@/components/simulation/viewer/useVtkTimestepKeyboardNavigation';

afterEach(cleanup);

function Viewer({ enabled = true, onMove }: { enabled?: boolean; onMove: (direction: -1 | 1) => void }) {
  useVtkTimestepKeyboardNavigation({ enabled, onMove });
  return <div data-testid="viewer"><canvas data-testid="canvas" /><input aria-label="Timestep" />
    <span role="slider" aria-valuenow={0} tabIndex={0}>Timeline</span><button>Save</button>
    <div role="tablist"><span role="tab" tabIndex={0}>Results</span></div>
    <div contentEditable suppressContentEditableWarning>Editable</div>
  </div>;
}

it('moves on left/right and repeated hardware keyboard events from the viewer', () => {
  const onMove = vi.fn();
  render(<Viewer onMove={onMove} />);
  expect(fireEvent.keyDown(screen.getByTestId('canvas'), { key: 'ArrowRight' })).toBe(false);
  fireEvent.keyDown(window, { key: 'ArrowLeft' });
  fireEvent.keyDown(window, { key: 'ArrowRight', repeat: true });
  expect(onMove.mock.calls).toEqual([[1], [-1], [1]]);
});

it('only routes to the active selected viewer and removes listeners on unmount', () => {
  const selected = vi.fn();
  const hidden = vi.fn();
  const view = render(<><Viewer onMove={selected} /><Viewer enabled={false} onMove={hidden} /></>);
  fireEvent.keyDown(window, { key: 'ArrowRight' });
  expect(selected).toHaveBeenCalledOnce();
  expect(hidden).not.toHaveBeenCalled();
  view.unmount();
  fireEvent.keyDown(window, { key: 'ArrowRight' });
  expect(selected).toHaveBeenCalledOnce();
});

it('preserves editing, sliders, toolbar buttons and tab navigation', () => {
  const onMove = vi.fn();
  render(<Viewer onMove={onMove} />);
  for (const target of [screen.getByRole('textbox'), screen.getByRole('slider'), screen.getByRole('button'),
    screen.getByRole('tab'), screen.getByText('Editable')]) {
    fireEvent.keyDown(target, { key: 'ArrowRight' });
  }
  expect(onMove).not.toHaveBeenCalled();
});

it('does not move behind an open modal or settings workspace', () => {
  const onMove = vi.fn();
  const view = render(<><Viewer onMove={onMove} /><div role="dialog" aria-modal="true" data-state="open" /></>);
  fireEvent.keyDown(window, { key: 'ArrowRight' });
  view.rerender(<><Viewer onMove={onMove} /><div className="preferences-page" data-ui-preferences-surface="true" /></>);
  fireEvent.keyDown(window, { key: 'ArrowLeft' });
  expect(onMove).not.toHaveBeenCalled();
});

it('ignores composing, modified and already consumed events', () => {
  const onMove = vi.fn();
  render(<Viewer onMove={onMove} />);
  for (const modifier of ['altKey', 'ctrlKey', 'metaKey', 'shiftKey', 'isComposing']) {
    fireEvent.keyDown(window, { key: 'ArrowRight', [modifier]: true });
  }
  const consumed = new KeyboardEvent('keydown', { key: 'ArrowRight', cancelable: true });
  consumed.preventDefault();
  window.dispatchEvent(consumed);
  fireEvent.keyDown(window, { key: 'ArrowUp' });
  expect(onMove).not.toHaveBeenCalled();
});
