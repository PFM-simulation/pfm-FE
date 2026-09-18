import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FloatingChatPopup } from '@/components/simulation/workbench/FloatingChatPopup';

beforeEach(() => {
  // jsdom does not implement pointer capture; keep pointer identity and coordinates intact.
  vi.stubGlobal('PointerEvent', class extends MouseEvent {
    pointerId: number;
    constructor(type: string, init: PointerEventInit) { super(type, init); this.pointerId = init.pointerId ?? 1; }
  });
  HTMLElement.prototype.setPointerCapture = vi.fn();
  HTMLElement.prototype.hasPointerCapture = vi.fn(() => true);
  HTMLElement.prototype.releasePointerCapture = vi.fn();
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('floating chat dismissal', () => {
  it.each([390, 1440])('shows the trash only while dragging and dismisses on drop at width %s', width => {
    vi.stubGlobal('innerWidth', width);
    const onOpenChange = vi.fn();
    const view = render(<FloatingChatPopup visible open={false} onOpenChange={onOpenChange}>Chat</FloatingChatPopup>);
    const trigger = document.querySelector<HTMLButtonElement>('[data-floating-chat-trigger]')!;
    const x = parseFloat(trigger.style.left) + parseFloat(trigger.style.width) / 2;
    const y = parseFloat(trigger.style.top) + parseFloat(trigger.style.height) / 2;
    expect(screen.queryByRole('status')).toBeNull();
    fireEvent.pointerDown(trigger, { pointerId: 1, button: 0, clientX: x, clientY: y });
    fireEvent.pointerMove(trigger, { pointerId: 1, clientX: x - 20, clientY: y });
    const trash = screen.getByRole('status');
    vi.spyOn(trash, 'getBoundingClientRect').mockReturnValue({ left: 100, right: 228, top: 600, bottom: 696 } as DOMRect);
    fireEvent.pointerMove(trigger, { pointerId: 1, clientX: 164, clientY: 648 });
    expect(trash.getAttribute('data-active')).toBe('true');
    fireEvent.pointerUp(trigger, { pointerId: 1, clientX: 164, clientY: 648 });
    expect(document.querySelector('[data-floating-chat-trigger]')).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
    expect(onOpenChange).toHaveBeenCalledWith(false);
    view.rerender(<FloatingChatPopup visible={false} open={false} onOpenChange={onOpenChange}>Chat</FloatingChatPopup>);
    view.rerender(<FloatingChatPopup visible open={false} onOpenChange={onOpenChange}>Chat</FloatingChatPopup>);
    expect(document.querySelector('[data-floating-chat-trigger]')).toBeNull();
  });

  it.each(['pointerCancel', 'lostPointerCapture', 'pointerUp'] as const)('keeps the trigger after %s outside the target and permits the next tap', endEvent => {
    const onOpenChange = vi.fn();
    render(<FloatingChatPopup visible open={false} onOpenChange={onOpenChange}>Chat</FloatingChatPopup>);
    const trigger = document.querySelector<HTMLButtonElement>('[data-floating-chat-trigger]')!;
    fireEvent.pointerDown(trigger, { pointerId: 1, button: 0, clientX: 900, clientY: 700 });
    fireEvent.pointerMove(trigger, { pointerId: 1, clientX: 800, clientY: 500 });
    fireEvent[endEvent](trigger, { pointerId: 1, clientX: 800, clientY: 500 });
    expect(screen.queryByRole('status')).toBeNull();
    fireEvent.click(trigger);
    expect(onOpenChange).not.toHaveBeenCalled();
    fireEvent.pointerDown(trigger, { pointerId: 2, button: 0, clientX: 800, clientY: 500 });
    fireEvent.pointerUp(trigger, { pointerId: 2, clientX: 800, clientY: 500 });
    fireEvent.click(trigger);
    expect(onOpenChange).toHaveBeenCalledWith(true);
  });
});
